import { describe, expect, it } from 'vitest';

import { connectionOptionsFromUrl } from './index.ts';

const TLS = { rejectUnauthorized: true, minVersion: 'TLSv1.2' };

describe('connectionOptionsFromUrl', () => {
  it('uses verified TLS for TiDB Cloud with ?sslaccept=strict', () => {
    expect(
      connectionOptionsFromUrl(
        'mysql://user.root:p%40ss@gateway01.example.tidbcloud.com:4000/mistri_dev_x?sslaccept=strict',
      ),
    ).toEqual({
      host: 'gateway01.example.tidbcloud.com',
      port: 4000,
      user: 'user.root',
      password: 'p@ss',
      database: 'mistri_dev_x',
      ssl: TLS,
    });
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])(
    'allows a plain connection to %s (Hostinger MySQL, CI MariaDB)',
    (host) => {
      const options = connectionOptionsFromUrl(`mysql://u:p@${host}/mistri`);
      expect(options.ssl).toBeUndefined();
      expect(options.port).toBe(3306);
    },
  );

  it('still allows TLS to localhost when asked', () => {
    expect(connectionOptionsFromUrl('mysql://u:p@localhost/db?sslaccept=strict').ssl).toEqual(TLS);
  });

  it('refuses a plain connection to a remote host', () => {
    expect(() => connectionOptionsFromUrl('mysql://u:p@db.example.com:3306/mistri')).toThrow(
      /sslaccept=strict/,
    );
  });

  it.each([
    'mysql://u:p@db.example.com/mistri?sslaccept=accept_invalid_certs',
    'postgres://u:p@localhost/mistri',
    'not a url',
  ])('rejects %s', (url) => {
    expect(() => connectionOptionsFromUrl(url)).toThrow();
  });
});
