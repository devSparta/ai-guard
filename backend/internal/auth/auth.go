package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/mail"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

type Tokens struct {
	Key     []byte
	Access  time.Duration
	Refresh time.Duration
}

func (t Tokens) Sign(id string) (string, error) {
	now := time.Now()
	claims := jwt.RegisteredClaims{
		Subject:   id,
		Issuer:    "ai-guard",
		IssuedAt:  jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(t.Access)),
	}

	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(t.Key)
}

func (t Tokens) Verify(raw string) (string, error) {
	claims := &jwt.RegisteredClaims{}
	key := func(*jwt.Token) (any, error) { return t.Key, nil }

	_, err := jwt.ParseWithClaims(
		raw, claims, key,
		jwt.WithValidMethods([]string{"HS256"}),
		jwt.WithIssuer("ai-guard"),
		jwt.WithExpirationRequired(),
	)

	return claims.Subject, err
}

func Hash(token string) []byte {
	digest := sha256.Sum256([]byte(token))
	return digest[:]
}

func Refresh() string {
	var buf [32]byte
	rand.Read(buf[:])
	return base64.RawURLEncoding.EncodeToString(buf[:])
}

func ValidRole(role string) bool {
	return role == "USER" || role == "SECURITY_ANALYST" || role == "ADMIN"
}

func Password(email, password, role string) (string, error) {
	address, err := mail.ParseAddress(email)
	validEmail := err == nil && address.Address == email && len(email) <= 254
	validLength := len(password) >= 12 && len(password) <= 72

	if !validEmail || !validLength || !ValidRole(role) {
		return "", errors.New("invalid email, password (12..72 bytes) or role")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hash), err
}

func Email(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}
