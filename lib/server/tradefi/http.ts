import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'

export function success(data: unknown, status = 200) {
  return NextResponse.json({ data, requestId: randomUUID(), asOf: new Date().toISOString(), mode: 'paper' }, { status, headers: { 'Cache-Control': 'no-store' } })
}
export function failure(code: string, status: number, retryable = false) {
  return NextResponse.json({ error: { code, message: code, retryable }, requestId: randomUUID() }, { status, headers: { 'Cache-Control': 'no-store' } })
}
