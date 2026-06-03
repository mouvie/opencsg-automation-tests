package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/opencsgs/csghub-lite/pkg/api"
)

func TestAPIAutomationSmokeSuite(t *testing.T) {
	s := newTestServer(t)
	handler := s.routes()

	t.Run("health endpoint returns ok", func(t *testing.T) {
		resp := doAutomationRequest(t, handler, http.MethodGet, "/api/health", nil)
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusOK)
		}

		var body map[string]string
		decodeAutomationJSON(t, resp, &body)
		if body["status"] != "ok" {
			t.Fatalf("status field = %q, want ok", body["status"])
		}
	})

	t.Run("pipeline tags expose supported api categories", func(t *testing.T) {
		resp := doAutomationRequest(t, handler, http.MethodGet, "/api/pipeline-tags", nil)
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusOK)
		}

		var body api.PipelineTagsResponse
		decodeAutomationJSON(t, resp, &body)
		if len(body.PipelineTags) == 0 {
			t.Fatal("pipeline_tags should not be empty")
		}
		if !automationHasPipelineCategory(body.PipelineTags, "language_model") {
			t.Fatalf("pipeline_tags missing language_model category: %#v", body.PipelineTags)
		}
	})

	t.Run("unknown local model returns structured api error", func(t *testing.T) {
		payload := map[string]string{"model": "missing/model"}
		resp := doAutomationRequest(t, handler, http.MethodPost, "/api/show", payload)
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusNotFound {
			t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusNotFound)
		}

		var body apiErrorResponse
		decodeAutomationJSON(t, resp, &body)
		if body.Error == "" || body.ErrorCode != http.StatusNotFound {
			t.Fatalf("error response = %#v, want non-empty 404 error", body)
		}
	})

	t.Run("openai compatible chat validates required model", func(t *testing.T) {
		payload := map[string]any{
			"messages": []map[string]string{{"role": "user", "content": "hello"}},
		}
		resp := doAutomationRequest(t, handler, http.MethodPost, "/v1/chat/completions", payload)
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusBadRequest)
		}

		var body struct {
			ErrorCode int `json:"errorCode"`
			Error     struct {
				Message string `json:"message"`
				Type    string `json:"type"`
			} `json:"error"`
		}
		decodeAutomationJSON(t, resp, &body)
		if body.ErrorCode != http.StatusBadRequest || body.Error.Type != "invalid_request_error" {
			t.Fatalf("openai error = %#v, want invalid_request_error 400", body)
		}
		if body.Error.Message != "model is required" {
			t.Fatalf("message = %q, want model is required", body.Error.Message)
		}
	})
}

func doAutomationRequest(t *testing.T, handler http.Handler, method, target string, payload any) *http.Response {
	t.Helper()

	var body *bytes.Reader
	if payload == nil {
		body = bytes.NewReader(nil)
	} else {
		data, err := json.Marshal(payload)
		if err != nil {
			t.Fatalf("marshal request payload: %v", err)
		}
		body = bytes.NewReader(data)
	}

	req := httptest.NewRequest(method, target, body)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	return w.Result()
}

func decodeAutomationJSON(t *testing.T, resp *http.Response, target any) {
	t.Helper()

	if got := resp.Header.Get("Content-Type"); got != "application/json" {
		t.Fatalf("content-type = %q, want application/json", got)
	}
	if err := json.NewDecoder(resp.Body).Decode(target); err != nil {
		t.Fatalf("decode response: %v", err)
	}
}

func automationHasPipelineCategory(groups []api.PipelineTagGroup, category string) bool {
	for _, group := range groups {
		if group.Category == category {
			return true
		}
	}
	return false
}
