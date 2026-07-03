'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ConnectionPermission,
  DatabaseConnection,
  DbProcess,
  ProcessRisk,
  summarizeProcessMetrics,
} from '@dbpm/shared/domain';
import {
  deleteConnection,
  getConnections,
  getProcesses,
  killProcess,
  testConnection,
} from './lib/api';
import { ConnectionForm } from './components/connection-form';

const PERMISSION_SHORT: Record<ConnectionPermission, string> = {
  [ConnectionPermission.READ_ONLY]: 'read-only',
  [ConnectionPermission.KILL_QUERY]: 'can kill query',
  [ConnectionPermission.KILL_SESSION]: 'can kill session',
};

function riskLabelClass(risk: ProcessRisk): React.CSSProperties {
  switch (risk) {
    case ProcessRisk.LOW:
      return { color: 'var(--ok)', background: '#d9efe2' };
    case ProcessRisk.MEDIUM:
      return { color: '#7a4b00', background: '#f6e0b9' };
    case ProcessRisk.HIGH:
      return { color: '#7e1f16', background: '#f3cbc6' };
    case ProcessRisk.CRITICAL:
      return { color: 'white', background: 'var(--danger)' };
    default:
      return {};
  }
}

const panelStyle: React.CSSProperties = {
  padding: 20,
  border: '1px solid var(--panel-border)',
  borderRadius: 20,
  background: 'var(--panel)',
  backdropFilter: 'blur(14px)',
};

export default function Dashboard() {
  const [connections, setConnections] = useState<DatabaseConnection[]>([]);
  const [processes, setProcesses] = useState<DbProcess[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DatabaseConnection | null>(null);

  const loadConnections = useCallback(async () => {
    try {
      setConnections(await getConnections());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar conexões.');
    }
  }, []);

  const loadProcesses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProcesses(await getProcesses(selectedConnectionId ?? undefined));
    } catch (err) {
      setProcesses([]);
      setError(err instanceof Error ? err.message : 'Falha ao carregar processos.');
    } finally {
      setLoading(false);
    }
  }, [selectedConnectionId]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  useEffect(() => {
    void loadProcesses();
  }, [loadProcesses]);

  const metrics = summarizeProcessMetrics(processes);
  const selectedProcess =
    processes.find((process) => process.id === selectedProcessId) ?? processes[0];

  async function handleKill(process: DbProcess) {
    const reason = window.prompt(
      `Motivo para ${process.sessionType === 'query' ? 'terminar a query' : 'matar a sessão'} (PID ${process.id})?`,
    );
    if (!reason) {
      return;
    }
    try {
      await killProcess(process.connectionId, process.id, {
        mode: process.sessionType,
        reason,
        requestedBy: 'console-user',
      });
      await loadProcesses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao encerrar processo.');
    }
  }

  async function handleTest(id: string) {
    try {
      const result = await testConnection(id);
      window.alert(result.message);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Falha no teste.');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Remover esta conexão?')) {
      return;
    }
    try {
      await deleteConnection(id);
      if (selectedConnectionId === id) {
        setSelectedConnectionId(null);
      }
      await loadConnections();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao remover.');
    }
  }

  return (
    <main style={{ display: 'grid', gridTemplateColumns: '280px 1fr 340px', gap: 20 }}>
      <aside style={panelStyle}>
        <p style={{ margin: 0, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 2 }}>
          DB Sentinel
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ marginTop: 10 }}>Connections</h1>
          <button
            onClick={() => setShowForm(true)}
            title="Nova conexão"
            style={{ border: 0, borderRadius: 999, width: 32, height: 32, background: 'var(--accent)', color: 'white', fontSize: 18, cursor: 'pointer' }}
          >
            +
          </button>
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          <button
            onClick={() => setSelectedConnectionId(null)}
            style={{
              textAlign: 'left',
              padding: 12,
              borderRadius: 16,
              border: selectedConnectionId === null ? '2px solid var(--accent)' : '1px solid var(--panel-border)',
              background: '#fffdf8',
              cursor: 'pointer',
            }}
          >
            <strong>Todas as conexões</strong>
            <div style={{ color: 'var(--muted)' }}>visão consolidada</div>
          </button>
          {connections.map((connection) => (
            <section
              key={connection.id}
              onClick={() => setSelectedConnectionId(connection.id)}
              style={{
                padding: 14,
                borderRadius: 16,
                background: '#fff7f0',
                border: selectedConnectionId === connection.id ? '2px solid var(--accent)' : '1px solid transparent',
                cursor: 'pointer',
              }}
            >
              <strong>{connection.name}</strong>
              <div style={{ color: 'var(--muted)' }}>
                {connection.database} •{' '}
                {PERMISSION_SHORT[
                  connection.permissions[connection.permissions.length - 1]
                ] ?? 'read-only'}
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleTest(connection.id);
                  }}
                  style={{ border: 0, background: 'transparent', color: 'var(--accent)', cursor: 'pointer', fontSize: 12, padding: 0 }}
                >
                  testar
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditing(connection);
                  }}
                  style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 12, padding: 0 }}
                >
                  editar
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(connection.id);
                  }}
                  style={{ border: 0, background: 'transparent', color: 'var(--danger)', cursor: 'pointer', fontSize: 12, padding: 0 }}
                >
                  remover
                </button>
              </div>
            </section>
          ))}
          {connections.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>Nenhuma conexão cadastrada.</p>
          )}
        </div>
      </aside>

      <section style={{ display: 'grid', gap: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14 }}>
          <MetricCard label="Active Connections" value={metrics.activeConnections.toString()} />
          <MetricCard label="Long Queries" value={metrics.longRunningQueries.toString()} />
          <MetricCard label="Locks" value={metrics.lockedProcesses.toString()} />
          <MetricCard label="Idle Sessions" value={metrics.idleConnections.toString()} />
          <MetricCard label="Critical Risk" value={metrics.criticalProcesses.toString()} />
        </div>

        <section style={panelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: 0 }}>Live Processes</h2>
              <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>
                Grid central do MVP com risco, tempo e capacidade de acao.
              </p>
            </div>
            <button
              onClick={() => void loadProcesses()}
              disabled={loading}
              style={{ border: 0, borderRadius: 999, padding: '10px 16px', background: 'var(--accent)', color: 'white', cursor: 'pointer', opacity: loading ? 0.6 : 1 }}
            >
              {loading ? 'Atualizando…' : 'Refresh Stream'}
            </button>
          </div>

          {error && (
            <p style={{ color: 'var(--danger)', marginTop: 0 }}>{error}</p>
          )}

          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--muted)' }}>
                <th>PID</th>
                <th>User</th>
                <th>Database</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Wait</th>
                <th>Risk</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {processes.map((process) => (
                <tr
                  key={`${process.connectionId}:${process.id}`}
                  onClick={() => setSelectedProcessId(process.id)}
                  style={{
                    borderTop: '1px solid rgba(94, 70, 35, 0.12)',
                    cursor: 'pointer',
                    background: selectedProcess?.id === process.id ? '#fff4ea' : 'transparent',
                  }}
                >
                  <td style={{ padding: '14px 0' }}>{process.id}</td>
                  <td>{process.user}</td>
                  <td>{process.database}</td>
                  <td>{process.state}</td>
                  <td>{Math.floor(process.durationSeconds / 60)}m</td>
                  <td>{process.waitInfo ?? '-'}</td>
                  <td>
                    <span
                      style={{
                        ...riskLabelClass(process.risk ?? ProcessRisk.LOW),
                        display: 'inline-block',
                        padding: '6px 10px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {process.risk}
                    </span>
                  </td>
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleKill(process);
                      }}
                      style={{ border: '1px solid rgba(138, 29, 24, 0.16)', borderRadius: 999, padding: '8px 14px', background: '#fff4f3', color: 'var(--danger)', cursor: 'pointer' }}
                    >
                      {process.sessionType === 'query' ? 'Terminate query' : 'Kill session'}
                    </button>
                  </td>
                </tr>
              ))}
              {processes.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} style={{ padding: '24px 0', color: 'var(--muted)' }}>
                    Nenhum processo ativo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </section>

      <aside style={panelStyle}>
        <p style={{ margin: 0, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 2 }}>
          Process Insight
        </p>
        {selectedProcess ? (
          <>
            <h2 style={{ marginTop: 10 }}>
              {selectedProcess.user} · {selectedProcess.sessionType}
            </h2>
            <p style={{ color: 'var(--muted)' }}>
              Risco {selectedProcess.risk} · {selectedProcess.durationSeconds}s em {selectedProcess.database}.
            </p>
            <code
              style={{ display: 'block', padding: 14, borderRadius: 16, background: '#221a15', color: '#f8e8d8', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
            >
              {selectedProcess.sql || '—'}
            </code>
            <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
              <PanelRow label="PID" value={selectedProcess.id} />
              <PanelRow label="Blocking signal" value={selectedProcess.waitInfo ?? 'nenhum'} />
              <PanelRow label="State" value={selectedProcess.state} />
              <PanelRow label="Host" value={selectedProcess.host} />
            </div>
          </>
        ) : (
          <p style={{ color: 'var(--muted)', marginTop: 10 }}>
            Selecione um processo para ver detalhes.
          </p>
        )}
      </aside>

      {(showForm || editing) && (
        <ConnectionForm
          connection={editing ?? undefined}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onCreated={() => void loadConnections()}
        />
      )}
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article style={{ padding: 16, border: '1px solid var(--panel-border)', borderRadius: 18, background: 'var(--panel)', backdropFilter: 'blur(14px)' }}>
      <div style={{ color: 'var(--muted)', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1.6 }}>
        {label}
      </div>
      <div style={{ marginTop: 10, fontSize: 28, fontWeight: 700 }}>{value}</div>
    </article>
  );
}

function PanelRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ paddingBottom: 12, borderBottom: '1px solid rgba(94, 70, 35, 0.12)' }}>
      <div style={{ color: 'var(--muted)', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1.6 }}>
        {label}
      </div>
      <div style={{ marginTop: 6, wordBreak: 'break-word' }}>{value}</div>
    </div>
  );
}
