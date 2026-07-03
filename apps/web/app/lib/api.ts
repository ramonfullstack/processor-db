import type {
  CreateConnectionInput,
  DatabaseConnection,
  DbProcess,
} from '@dbpm/shared/domain';

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export interface TestConnectionResult {
  ok: boolean;
  message: string;
}

export interface KillProcessBody {
  mode: 'query' | 'session';
  reason: string;
  requestedBy: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (body?.message) {
        message = Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message;
      }
    } catch {
      // resposta sem corpo JSON
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export function getConnections(): Promise<DatabaseConnection[]> {
  return request('/connections');
}

export function createConnection(
  input: CreateConnectionInput,
): Promise<DatabaseConnection> {
  return request('/connections', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateConnection(
  id: string,
  input: CreateConnectionInput,
): Promise<DatabaseConnection> {
  return request(`/connections/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function deleteConnection(id: string): Promise<void> {
  return request(`/connections/${id}`, { method: 'DELETE' });
}

export function testConnection(id: string): Promise<TestConnectionResult> {
  return request(`/connections/${id}/test`, { method: 'POST' });
}

export function getProcesses(connectionId?: string): Promise<DbProcess[]> {
  const query = connectionId
    ? `?connectionId=${encodeURIComponent(connectionId)}`
    : '';
  return request(`/processes${query}`);
}

export function killProcess(
  connectionId: string,
  processId: string,
  body: KillProcessBody,
): Promise<unknown> {
  return request(
    `/processes/${encodeURIComponent(connectionId)}/${encodeURIComponent(
      processId,
    )}/kill`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}
