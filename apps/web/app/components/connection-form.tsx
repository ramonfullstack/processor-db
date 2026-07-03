'use client';

import { useState } from 'react';
import {
  ConnectionPermission,
  ConnectionTransport,
  CreateConnectionInput,
  DatabaseConnection,
  DatabaseEngine,
  parseConnectionString,
} from '@dbpm/shared/domain';
import { createConnection, updateConnection } from '../lib/api';

const PERMISSION_LABELS: Record<ConnectionPermission, string> = {
  [ConnectionPermission.READ_ONLY]: 'Read-only',
  [ConnectionPermission.KILL_QUERY]: 'Can kill query',
  [ConnectionPermission.KILL_SESSION]: 'Can kill session',
};

interface FormState {
  name: string;
  engine: DatabaseEngine;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  sslEnabled: boolean;
  rejectUnauthorized: boolean;
  caCert: string;
  permissions: ConnectionPermission[];
  transport: ConnectionTransport;
  bastionHost: string;
  bastionPort: string;
  bastionUser: string;
  authMethod: 'key' | 'password';
  privateKey: string;
  passphrase: string;
  bastionPassword: string;
  localBindPort: string;
}

const INITIAL: FormState = {
  name: '',
  engine: DatabaseEngine.MYSQL,
  host: 'localhost',
  port: '3306',
  database: '',
  username: '',
  password: '',
  sslEnabled: false,
  rejectUnauthorized: true,
  caCert: '',
  permissions: [ConnectionPermission.READ_ONLY, ConnectionPermission.KILL_QUERY],
  transport: ConnectionTransport.DIRECT,
  bastionHost: '',
  bastionPort: '22',
  bastionUser: '',
  authMethod: 'key',
  privateKey: '',
  passphrase: '',
  bastionPassword: '',
  localBindPort: '',
};

function stateFromConnection(c: DatabaseConnection): FormState {
  const ssh =
    c.auth.transportConfig.mode === ConnectionTransport.SSH_TUNNEL
      ? c.auth.transportConfig.ssh
      : undefined;
  return {
    ...INITIAL,
    name: c.name,
    engine: c.engine as DatabaseEngine,
    host: c.host,
    port: String(c.port),
    database: c.database,
    username: c.username,
    password: '',
    sslEnabled: c.auth.ssl?.enabled ?? false,
    rejectUnauthorized: c.auth.ssl?.rejectUnauthorized ?? true,
    caCert: '',
    permissions: c.permissions,
    transport: c.transport,
    bastionHost: ssh?.bastionHost ?? '',
    bastionPort: ssh ? String(ssh.bastionPort) : '22',
    bastionUser: ssh?.bastionUser ?? '',
    authMethod: ssh?.password ? 'password' : 'key',
    localBindPort: ssh?.localBindPort ? String(ssh.localBindPort) : '',
  };
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid var(--panel-border)',
  background: '#fffdf8',
  color: 'var(--text)',
  fontFamily: 'inherit',
  fontSize: 14,
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: 1.2,
  color: 'var(--muted)',
  marginBottom: 6,
};

export function ConnectionForm({
  onClose,
  onCreated,
  connection,
}: {
  onClose: () => void;
  onCreated: () => void;
  connection?: DatabaseConnection;
}) {
  const isEdit = Boolean(connection);
  const [form, setForm] = useState<FormState>(
    connection ? stateFromConnection(connection) : INITIAL,
  );
  const [connString, setConnString] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  function applyConnectionString() {
    setError(null);
    try {
      const parsed = parseConnectionString(connString);
      setForm((prev) => ({
        ...prev,
        engine: parsed.engine ?? prev.engine,
        host: parsed.host ?? prev.host,
        port: parsed.port ? String(parsed.port) : prev.port,
        database: parsed.database ?? prev.database,
        username: parsed.username ?? prev.username,
        password: parsed.password ?? prev.password,
        sslEnabled: parsed.ssl?.enabled ?? prev.sslEnabled,
        name: prev.name || parsed.database || prev.name,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'String invalida.');
    }
  }

  function togglePermission(permission: ConnectionPermission) {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(permission)
        ? prev.permissions.filter((p) => p !== permission)
        : [...prev.permissions, permission],
    }));
  }

  function buildInput(): CreateConnectionInput {
    const isSsh = form.transport === ConnectionTransport.SSH_TUNNEL;
    return {
      name: form.name.trim(),
      engine: form.engine,
      host: form.host.trim(),
      port: Number(form.port),
      database: form.database.trim(),
      username: form.username.trim(),
      password: form.password || undefined,
      ssl: form.sslEnabled
        ? {
            enabled: true,
            rejectUnauthorized: form.rejectUnauthorized,
            caCert: form.caCert || undefined,
          }
        : undefined,
      permissions: form.permissions,
      transport: form.transport,
      ssh: isSsh
        ? {
            bastionHost: form.bastionHost.trim(),
            bastionPort: Number(form.bastionPort),
            bastionUser: form.bastionUser.trim(),
            authMethod: form.authMethod,
            privateKey:
              form.authMethod === 'key' ? form.privateKey : undefined,
            passphrase:
              form.authMethod === 'key' ? form.passphrase || undefined : undefined,
            password:
              form.authMethod === 'password' ? form.bastionPassword : undefined,
            localBindPort: form.localBindPort
              ? Number(form.localBindPort)
              : undefined,
          }
        : undefined,
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (connection) {
        await updateConnection(connection.id, buildInput());
      } else {
        await createConnection(buildInput());
      }
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const isSsh = form.transport === ConnectionTransport.SSH_TUNNEL;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(28, 24, 18, 0.45)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: '40px 20px',
        overflowY: 'auto',
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        style={{
          width: 'min(560px, 100%)',
          padding: 24,
          borderRadius: 20,
          background: 'var(--bg)',
          border: '1px solid var(--panel-border)',
          display: 'grid',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{isEdit ? 'Editar conexão' : 'Nova conexão'}</h2>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 0, background: 'transparent', fontSize: 20, cursor: 'pointer' }}
          >
            ×
          </button>
        </div>

        <div>
          <label style={labelStyle}>Connection string (opcional)</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              style={fieldStyle}
              placeholder="mysql://user:senha@host:3306/db"
              value={connString}
              onChange={(e) => setConnString(e.target.value)}
            />
            <button
              type="button"
              onClick={applyConnectionString}
              style={{
                border: 0,
                borderRadius: 10,
                padding: '0 16px',
                background: 'var(--accent)',
                color: 'white',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Preencher
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Nome</label>
            <input style={fieldStyle} value={form.name} onChange={(e) => set('name', e.target.value)} required />
          </div>
          <div>
            <label style={labelStyle}>Engine</label>
            <select
              style={fieldStyle}
              value={form.engine}
              onChange={(e) => set('engine', e.target.value as DatabaseEngine)}
            >
              <option value={DatabaseEngine.MYSQL}>MySQL</option>
              <option value={DatabaseEngine.POSTGRES}>PostgreSQL</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Host</label>
            <input style={fieldStyle} value={form.host} onChange={(e) => set('host', e.target.value)} required />
          </div>
          <div>
            <label style={labelStyle}>Porta</label>
            <input style={fieldStyle} type="number" value={form.port} onChange={(e) => set('port', e.target.value)} required />
          </div>
          <div>
            <label style={labelStyle}>Database</label>
            <input style={fieldStyle} value={form.database} onChange={(e) => set('database', e.target.value)} required />
          </div>
          <div>
            <label style={labelStyle}>Usuário</label>
            <input style={fieldStyle} value={form.username} onChange={(e) => set('username', e.target.value)} required />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Senha</label>
            <input
              style={fieldStyle}
              type="password"
              placeholder={isEdit ? 'deixe em branco para manter a atual' : ''}
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
            />
          </div>
        </div>

        <div>
          <label style={labelStyle}>Permissões</label>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {Object.values(ConnectionPermission).map((permission) => (
              <label key={permission} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={form.permissions.includes(permission)}
                  onChange={() => togglePermission(permission)}
                />
                {PERMISSION_LABELS[permission]}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={form.sslEnabled} onChange={(e) => set('sslEnabled', e.target.checked)} />
            <span style={{ ...labelStyle, margin: 0 }}>Habilitar SSL/TLS</span>
          </label>
          {form.sslEnabled && (
            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={form.rejectUnauthorized}
                  onChange={(e) => set('rejectUnauthorized', e.target.checked)}
                />
                Validar certificado (rejectUnauthorized)
              </label>
              <div>
                <label style={labelStyle}>CA cert (PEM, opcional)</label>
                <textarea
                  style={{ ...fieldStyle, minHeight: 70, fontFamily: 'monospace' }}
                  value={form.caCert}
                  onChange={(e) => set('caCert', e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <div>
          <label style={labelStyle}>Transporte</label>
          <select
            style={fieldStyle}
            value={form.transport}
            onChange={(e) => set('transport', e.target.value as ConnectionTransport)}
          >
            <option value={ConnectionTransport.DIRECT}>Direto</option>
            <option value={ConnectionTransport.SSH_TUNNEL}>Túnel SSH</option>
          </select>
        </div>

        {isSsh && (
          <fieldset style={{ border: '1px solid var(--panel-border)', borderRadius: 12, padding: 14, display: 'grid', gap: 12 }}>
            <legend style={{ ...labelStyle, margin: 0, padding: '0 6px' }}>Bastion SSH</legend>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
              <div>
                <label style={labelStyle}>Bastion host</label>
                <input style={fieldStyle} value={form.bastionHost} onChange={(e) => set('bastionHost', e.target.value)} required={isSsh} />
              </div>
              <div>
                <label style={labelStyle}>Porta</label>
                <input style={fieldStyle} type="number" value={form.bastionPort} onChange={(e) => set('bastionPort', e.target.value)} />
              </div>
            </div>
            <div>
              <label style={labelStyle}>Usuário do bastion</label>
              <input style={fieldStyle} value={form.bastionUser} onChange={(e) => set('bastionUser', e.target.value)} required={isSsh} />
            </div>
            <div>
              <label style={labelStyle}>Autenticação</label>
              <select
                style={fieldStyle}
                value={form.authMethod}
                onChange={(e) => set('authMethod', e.target.value as 'key' | 'password')}
              >
                <option value="key">Chave privada</option>
                <option value="password">Senha</option>
              </select>
            </div>
            {form.authMethod === 'key' ? (
              <>
                <div>
                  <label style={labelStyle}>Chave privada (PEM)</label>
                  <textarea
                    style={{ ...fieldStyle, minHeight: 90, fontFamily: 'monospace' }}
                    value={form.privateKey}
                    onChange={(e) => set('privateKey', e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Passphrase (opcional)</label>
                  <input style={fieldStyle} type="password" value={form.passphrase} onChange={(e) => set('passphrase', e.target.value)} />
                </div>
              </>
            ) : (
              <div>
                <label style={labelStyle}>Senha do bastion</label>
                <input style={fieldStyle} type="password" value={form.bastionPassword} onChange={(e) => set('bastionPassword', e.target.value)} />
              </div>
            )}
            <div>
              <label style={labelStyle}>Porta local (opcional)</label>
              <input style={fieldStyle} type="number" value={form.localBindPort} onChange={(e) => set('localBindPort', e.target.value)} />
            </div>
          </fieldset>
        )}

        {error && (
          <p style={{ margin: 0, color: 'var(--danger)', fontSize: 14 }}>{error}</p>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{ border: '1px solid var(--panel-border)', borderRadius: 999, padding: '10px 18px', background: 'transparent', cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{ border: 0, borderRadius: 999, padding: '10px 20px', background: 'var(--accent)', color: 'white', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
          >
            {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Salvar conexão'}
          </button>
        </div>
      </form>
    </div>
  );
}
