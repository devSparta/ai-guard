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
	Action *domain.AgentPause
	Output string
	Grant  []byte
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
	c := t.service.Checkpoints
	if c == nil {
		return ErrScan
	}
	data, err := json.Marshal(value)
	if err != nil {
		return err
	}

	nonce := make([]byte, c.NonceSize())
	if _, err = rand.Read(nonce); err != nil {
		return err
	}

	aad := t.binding(req, t.reply.Security.Decision)
	t.job.ResumeData = c.Seal(nonce, nonce, data, aad)
	return nil
}

func (t *turn) restore(req domain.AgentRequest) (checkpoint, error) {
	var value checkpoint
	c, data := t.service.Checkpoints, t.job.ResumeData
	if c == nil || len(data) < c.NonceSize()+c.Overhead() {
		return value, domain.ErrConflict
	}

	n := c.NonceSize()
	plain, err := c.Open(nil, data[:n], data[n:], t.binding(req, t.job.ApprovalKind))
	if err != nil || json.Unmarshal(plain, &value) != nil || (value.Action == nil) == (value.Output == "") {
		return checkpoint{}, domain.ErrConflict
	}
	return value, nil
}
