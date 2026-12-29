import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import App from '../App';

describe('RelayQ Ops Control Plane', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('renders seeded telemetry charts and processes queued jobs on Run Worker', async () => {
    render(<App />);

    expect(await screen.findByText(/Webhook Delivery & Queue Control Plane/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Queue State Distribution Donut/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Job Delivery Attempts Chart/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tenant Rate-Limit Token Buckets/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Run Worker/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Run Worker \(0\)/i })).toBeInTheDocument();
    });
  });

  test('tests Idempotency-Key deduplication, HTTP 429 burst throttling, DLQ replay & HMAC verify', async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: /Enqueue & Chaos Lab/i }));
    const enqueueBtn = screen.getByRole('button', { name: /Enqueue Webhook Job/i });
    fireEvent.click(enqueueBtn);
    await waitFor(() => {
      expect(screen.getByText(/HTTP 201 Enqueued/i)).toBeInTheDocument();
    });

    // Second submit with same Idempotency-Key triggers deduplicated replay
    fireEvent.click(enqueueBtn);
    await waitFor(() => {
      expect(screen.getByText(/HTTP 200 Idempotent Replay/i)).toBeInTheDocument();
    });

    // Fire 7x free-tier burst -> triggers HTTP 429
    fireEvent.click(screen.getByRole('button', { name: /Fire 7x Free-Tier Burst/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/HTTP 429 Throttled/i).length).toBeGreaterThanOrEqual(1);
    });

    // Replay DLQ job in DLQ & Jobs view
    fireEvent.click(screen.getByRole('button', { name: /DLQ & Jobs/i }));
    const replayAllBtn = await screen.findByRole('button', { name: /Replay All DLQ/i });
    fireEvent.click(replayAllBtn);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Replay All DLQ/i })).not.toBeInTheDocument();
    });

    // HMAC Webhook Sign -> Verify -> Tamper Verify Rejected
    fireEvent.click(screen.getByRole('button', { name: /HMAC Verifier & API/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sign Payload/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Verify Signature/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify Signature/i }));
    await waitFor(() => {
      expect(screen.getByText(/Authentic Signature/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Tamper Body & Re-Verify/i }));
    await waitFor(() => {
      expect(screen.getByText(/Verification Rejected/i)).toBeInTheDocument();
    });
  });
});
