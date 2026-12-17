package domain

import "errors"

var ErrDenied = errors.New("unauthorized")
var ErrConflict = errors.New("conflict")
var ErrExpired = errors.New("approval expired")
