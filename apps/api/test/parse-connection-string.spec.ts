import {
  ConnectionTransport,
  DatabaseEngine,
  parseConnectionString,
} from '@dbpm/shared/domain';

describe('parseConnectionString', () => {
  it('parseia uma string MySQL completa', () => {
    const parsed = parseConnectionString(
      'mysql://root:secret@db.example.com:3307/erp',
    );
    expect(parsed).toMatchObject({
      engine: DatabaseEngine.MYSQL,
      host: 'db.example.com',
      port: 3307,
      database: 'erp',
      username: 'root',
      password: 'secret',
      transport: ConnectionTransport.DIRECT,
    });
  });

  it('usa a porta padrao 5432 para postgres sem porta', () => {
    const parsed = parseConnectionString('postgres://app@localhost/appdb');
    expect(parsed.engine).toBe(DatabaseEngine.POSTGRES);
    expect(parsed.port).toBe(5432);
    expect(parsed.username).toBe('app');
    expect(parsed.password).toBeUndefined();
  });

  it('aceita o scheme postgresql://', () => {
    const parsed = parseConnectionString('postgresql://u:p@h:6000/d');
    expect(parsed.engine).toBe(DatabaseEngine.POSTGRES);
    expect(parsed.port).toBe(6000);
  });

  it('detecta SSL via sslmode=require', () => {
    const parsed = parseConnectionString(
      'postgres://u:p@h:5432/d?sslmode=require',
    );
    expect(parsed.ssl).toEqual({ enabled: true });
  });

  it('nao habilita SSL com sslmode=disable', () => {
    const parsed = parseConnectionString(
      'postgres://u:p@h:5432/d?sslmode=disable',
    );
    expect(parsed.ssl).toBeUndefined();
  });

  it('decodifica caracteres percent-encoded na senha', () => {
    const parsed = parseConnectionString('mysql://u:p%40ss%3Aword@h:3306/d');
    expect(parsed.password).toBe('p@ss:word');
  });

  it('lanca para scheme nao suportado', () => {
    expect(() => parseConnectionString('oracle://u:p@h/d')).toThrow(
      /nao suportado/,
    );
  });

  it('lanca para string vazia', () => {
    expect(() => parseConnectionString('   ')).toThrow(/vazia/);
  });

  it('lanca para string invalida', () => {
    expect(() => parseConnectionString('nao-e-url')).toThrow(/invalida/);
  });
});
