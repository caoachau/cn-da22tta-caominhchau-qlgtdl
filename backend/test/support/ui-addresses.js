function port(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a valid TCP port`);
  }
  return value;
}

export const apiPort = port('UI_TEST_API_PORT', 5005);
export const adminPort = port('UI_TEST_ADMIN_PORT', 5177);
export const hostOrigin = `http://127.0.0.1:${port('UI_TEST_HOST_PORT',5187)}`;
export const customerOrigin = `http://127.0.0.1:${port('UI_TEST_CUSTOMER_PORT',5192)}`;
export const apiOrigin = `http://127.0.0.1:${apiPort}`;
export const adminOrigin = `http://127.0.0.1:${adminPort}`;
