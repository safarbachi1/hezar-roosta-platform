# TLS Certificates Directory

Place your production TLS certificate and private key in this directory (never commit private keys to Git):

- `fullchain.pem` — Server certificate + intermediate CA chain
- `privkey.pem` — Private key (`chmod 600`)

## Generate Self-Signed Staging Certificates

```bash
openssl req -x509 -nodes -days 365 -newkey rsa:4096 \
  -keyout infra/nginx/certs/privkey.pem \
  -out infra/nginx/certs/fullchain.pem \
  -subj "/C=IR/ST=Tehran/L=Tehran/O=HezarRoosta/CN=localhost"
```
