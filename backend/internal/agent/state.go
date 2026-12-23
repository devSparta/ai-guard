package agent

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
)

// MaxStateBytes — наибольший размер состояния агента на время ожидания одобрения.
const MaxStateBytes = 512 << 10

var (
	// ErrInvalidState — состояние повреждено, подменено, чужое или просрочено. Resume невозможен.
	ErrInvalidState = errors.New("agent: invalid or expired state")
	// ErrStateTooLarge — диалог слишком большой, чтобы сохранить его до одобрения.
	ErrStateTooLarge = errors.New("agent: state too large")
)

// runState — всё, что нужно агенту, чтобы продолжить запуск после одобрения.
type runState struct {
	Version     int              `json:"v"`
	CreatedAt   time.Time        `json:"created_at"`
	Messages    []llm.Message    `json:"messages"`
	Pending     llm.ToolCall     `json:"pending"`
	Remaining   []llm.ToolCall   `json:"remaining,omitempty"`
	Steps       int              `json:"steps"`
	Calls       int              `json:"calls"`
	SideEffects int              `json:"side_effects"`
	Taint       *toolguard.Taint `json:"taint,omitempty"`
	// Held – результат вызова Pending, который ждёт одобрения; nil – одобрения ждёт сам вызов.
	Held *heldResult `json:"held,omitempty"`
}

// heldResult – результат уже выполненного инструмента.
type heldResult struct {
	Source  string `json:"source"`
	Content string `json:"content"`
}

// stateCodec шифрует состояние AES-256-GCM. Шифр одновременно скрывает содержимое
// (в нём текст документов) и защищает от подмены. Связанные данные (AAD) — запуск, действие,
// организация и пользователь: состояние нельзя подставить в чужой запуск или другому пользователю.
type stateCodec struct {
	aead cipher.AEAD
	ttl  time.Duration
	now  func() time.Time
}

func newStateCodec(key []byte, ttl time.Duration, now func() time.Time) (stateCodec, error) {
	if len(key) != 32 {
		return stateCodec{}, fmt.Errorf("agent: state key must be 32 bytes, got %d", len(key))
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return stateCodec{}, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return stateCodec{}, err
	}
	return stateCodec{aead: aead, ttl: ttl, now: now}, nil
}

func stateAAD(ac domain.AgentContext, actionID string) []byte {
	return []byte("aiguard-agent-state-v1\x00" + ac.RunID + "\x00" + actionID + "\x00" + ac.OrganizationID + "\x00" + ac.UserID)
}

func (c stateCodec) seal(ac domain.AgentContext, actionID string, st runState) ([]byte, error) {
	st.Version, st.CreatedAt = 1, c.now().UTC()
	plain, err := json.Marshal(st)
	if err != nil {
		return nil, err
	}
	if len(plain) > MaxStateBytes {
		return nil, ErrStateTooLarge
	}
	nonce := make([]byte, c.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return c.aead.Seal(nonce, nonce, plain, stateAAD(ac, actionID)), nil
}

func (c stateCodec) open(ac domain.AgentContext, actionID string, sealed []byte) (runState, error) {
	n := c.aead.NonceSize()
	if len(sealed) < n || len(sealed) > MaxStateBytes+n+c.aead.Overhead() {
		return runState{}, ErrInvalidState
	}
	plain, err := c.aead.Open(nil, sealed[:n], sealed[n:], stateAAD(ac, actionID))
	if err != nil {
		return runState{}, ErrInvalidState
	}
	var st runState
	if err := json.Unmarshal(plain, &st); err != nil || st.Version != 1 {
		return runState{}, ErrInvalidState
	}
	if age := c.now().Sub(st.CreatedAt); age < 0 || age > c.ttl {
		return runState{}, ErrInvalidState
	}
	return st, nil
}

// StateKeyFromHex разбирает ключ шифрования состояния из переменной окружения AGENT_STATE_KEY
// (64 шестнадцатеричных символа = 32 байта). Сгенерировать:
// python -c "import secrets; print(secrets.token_hex(32))"
func StateKeyFromHex(s string) ([]byte, error) {
	key, err := hex.DecodeString(strings.TrimSpace(s))
	if err != nil || len(key) != 32 {
		return nil, errors.New("agent: AGENT_STATE_KEY must be 64 hex characters")
	}
	return key, nil
}
