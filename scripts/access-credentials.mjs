import { randomBytes, scryptSync } from "node:crypto";

export function accessConfig(password, version = "1") {
  if (password.length < 20 || password.length > 128 || !/^[1-9]\d{0,9}$/.test(version)) {
    throw new Error("Use a unique password of 20–128 characters and a positive integer version.");
  }
  const salt = randomBytes(16);
  const digest = scryptSync(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 });
  return {
    KAIRO_ACCESS_PASSWORD_HASH: ["scrypt-v1", salt.toString("hex"), digest.toString("hex")].join(":"),
    KAIRO_ACCESS_SESSION_SECRET: randomBytes(32).toString("hex"),
    KAIRO_ACCESS_SESSION_VERSION: version,
    KAIRO_ACCESS_GATE_ENABLED: "true",
  };
}
