import {
  DbProcess,
  ProcessRisk,
  ProcessState,
  summarizeProcessMetrics,
} from '@dbpm/shared/domain';

const processes: DbProcess[] = [
  {
    id: '90210',
    engine: 'mysql',
    connectionId: 'mysql-prod',
    user: 'report_user',
    database: 'erp',
    host: '10.0.0.24',
    state: ProcessState.RUNNING,
    durationSeconds: 743,
    sql: 'SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id',
    waitInfo: 'Sending data',
    sessionType: 'query',
    risk: ProcessRisk.LOW,
  },
  {
    id: '31244',
    engine: 'postgres',
    connectionId: 'pg-staging',
    user: 'migration_user',
    database: 'app',
    host: '10.0.1.15',
    state: ProcessState.RUNNING,
    durationSeconds: 108,
    sql: 'ALTER TABLE invoices ADD COLUMN external_id text',
    waitInfo: 'relation lock',
    sessionType: 'session',
    risk: ProcessRisk.CRITICAL,
  },
  {
    id: '31251',
    engine: 'postgres',
    connectionId: 'pg-staging',
    user: 'api',
    database: 'app',
    host: '10.0.1.77',
    state: ProcessState.WAITING,
    durationSeconds: 482,
    sql: 'UPDATE payments SET status = $1 WHERE id = $2',
    waitInfo: 'blocked by xid lock',
    sessionType: 'query',
    risk: ProcessRisk.HIGH,
  },
];

const metrics = summarizeProcessMetrics(processes);

function riskLabelClass(risk: ProcessRisk) {
  switch (risk) {
    case ProcessRisk.LOW:
      return { color: 'var(--ok)', background: '#d9efe2' };
    case ProcessRisk.MEDIUM:
      return { color: '#7a4b00', background: '#f6e0b9' };
    case ProcessRisk.HIGH:
      return { color: '#7e1f16', background: '#f3cbc6' };
    case ProcessRisk.CRITICAL:
      return { color: 'white', background: 'var(--danger)' };
  }
}

export default function HomePage() {
  return (
    <main
      style={{
        display: 'grid',
        gridTemplateColumns: '280px 1fr 340px',
        gap: 20,
      }}
    >
      <aside
        style={{
          padding: 20,
          border: '1px solid var(--panel-border)',
          borderRadius: 20,
          background: 'var(--panel)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <p style={{ margin: 0, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 2 }}>
          DB Sentinel
        </p>
        <h1 style={{ marginTop: 10 }}>Connections</h1>
        <div style={{ display: 'grid', gap: 12 }}>
          <section style={{ padding: 14, borderRadius: 16, background: '#fff7f0' }}>
            <strong>MySQL Production</strong>
            <div style={{ color: 'var(--muted)' }}>erp • can kill query</div>
          </section>
          <section style={{ padding: 14, borderRadius: 16, background: '#fffdf8' }}>
            <strong>PostgreSQL Staging</strong>
            <div style={{ color: 'var(--muted)' }}>app • can kill session</div>
          </section>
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

        <section
          style={{
            padding: 20,
            border: '1px solid var(--panel-border)',
            borderRadius: 20,
            background: 'var(--panel)',
            backdropFilter: 'blur(14px)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: 0 }}>Live Processes</h2>
              <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>
                Grid central do MVP com risco, tempo e capacidade de acao.
              </p>
            </div>
            <button
              style={{
                border: 0,
                borderRadius: 999,
                padding: '10px 16px',
                background: 'var(--accent)',
                color: 'white',
              }}
            >
              Refresh Stream
            </button>
          </div>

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
                <tr key={process.id} style={{ borderTop: '1px solid rgba(94, 70, 35, 0.12)' }}>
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
                      style={{
                        border: '1px solid rgba(138, 29, 24, 0.16)',
                        borderRadius: 999,
                        padding: '8px 14px',
                        background: '#fff4f3',
                        color: 'var(--danger)',
                      }}
                    >
                      {process.sessionType === 'query' ? 'Terminate query' : 'Kill session'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </section>

      <aside
        style={{
          padding: 20,
          border: '1px solid var(--panel-border)',
          borderRadius: 20,
          background: 'var(--panel)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <p style={{ margin: 0, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 2 }}>
          Process Insight
        </p>
        <h2 style={{ marginTop: 10 }}>Migration session</h2>
        <p style={{ color: 'var(--muted)' }}>
          Risco critico por conter padrao de migration e lock de relacao.
        </p>
        <code
          style={{
            display: 'block',
            padding: 14,
            borderRadius: 16,
            background: '#221a15',
            color: '#f8e8d8',
            whiteSpace: 'pre-wrap',
          }}
        >
          ALTER TABLE invoices ADD COLUMN external_id text
        </code>

        <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
          <PanelRow label="Blocking signal" value="relation lock" />
          <PanelRow label="Suggested action" value="Require admin confirmation" />
          <PanelRow label="Audit policy" value="Reason mandatory before terminate" />
          <PanelRow label="Next step" value="Explain plan and identify dependents" />
        </div>
      </aside>
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article
      style={{
        padding: 16,
        border: '1px solid var(--panel-border)',
        borderRadius: 18,
        background: 'var(--panel)',
        backdropFilter: 'blur(14px)',
      }}
    >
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
      <div style={{ marginTop: 6 }}>{value}</div>
    </div>
  );
}
