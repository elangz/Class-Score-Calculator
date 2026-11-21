/**
 * MySQL connection pool. Server-only: importing this from a Client Component
 * is a build error, so credentials can't reach the browser.
 */
import "server-only";
import mysql from "mysql2/promise";

declare global {
  // Reuse one pool across hot reloads in development.
  var __cscDbPool: mysql.Pool | undefined;
}

function createPool(): mysql.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env.local, e.g. mysql://user:password@localhost:3306/class_score_calculator"
    );
  }
  return mysql.createPool({
    uri: url,
    connectionLimit: 5,
    // Store and read every DATETIME as UTC.
    timezone: "Z",
    dateStrings: false,
    // Never allow multiple statements in one query: limits SQL injection impact.
    multipleStatements: false,
  });
}

export function getPool(): mysql.Pool {
  if (!globalThis.__cscDbPool) {
    globalThis.__cscDbPool = createPool();
  }
  return globalThis.__cscDbPool;
}
