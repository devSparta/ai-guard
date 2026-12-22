package chat

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"io"

	"golang.org/x/crypto/hkdf"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type checkpoint struct {
	History []domain.Exchange
	Action  *domain.AgentPause
	Output  string
	Grant   []byte
}

func NewCheckpointCipher(stateKey []byte) (cipher.AEAD, error) {
	if len(stateKey) != 32 {
		return nil, aes.KeySizeError(len(stateKey))
	}
	key := make([]byte, 32)
	reader := hkdf.New(sha256.New, stateKey, nil, []byte("ai-guard/chat/checkpoint/v1"))
	if _, err := io.ReadFull(reader, key); err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func (t *turn) binding(req domain.AgentRequest, kind domain.SecurityDecision) []byte {
	return t.service.digest(t.job.ID, t.actor.Org, t.actor.ID, t.session, t.actor.Roles,
		req.Prompt, req.Documents, t.policies, kind)
}

func (t *turn) saveCheckpoint(req domain.AgentRequest, value checkpoint) error {
	aad := t.binding(req, t.reply.Security.Decision)
	data, err := t.service.seal(value, aad)
	if err == nil {
		t.job.ResumeData = data
	}
	return err
}

func (s Service) seal(value any, aad []byte) ([]byte, error) {
	c := s.Checkpoints
	if c == nil {
		return nil, ErrScan
	}
	data, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}

	nonce := make([]byte, c.NonceSize())
	if _, err = rand.Read(nonce); err != nil {
		return nil, err
	}

	return c.Seal(nonce, nonce, data, aad), nil
}

func (s Service) open(data, aad []byte, dest any) error {
	c := s.Checkpoints
	if c == nil || len(data) < c.NonceSize()+c.Overhead() {
		return domain.ErrConflict
	}
	n := c.NonceSize()
	plain, err := c.Open(nil, data[:n], data[n:], aad)
	if err != nil || json.Unmarshal(plain, dest) != nil {
		return domain.ErrConflict
	}
	return nil
}

func (t *turn) restore(req domain.AgentRequest) (checkpoint, error) {
	var value checkpoint
	err := t.service.open(t.job.ResumeData, t.binding(req, t.job.ApprovalKind), &value)
	if err != nil || (value.Action == nil) == (value.Output == "") {
		return checkpoint{}, domain.ErrConflict
	}
	return value, nil
}
