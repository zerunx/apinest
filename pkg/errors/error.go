package errors

type BizError struct {
	Key     string
	Code    int
	Message string
}

func (e *BizError) Error() string {
	return e.Message
}
