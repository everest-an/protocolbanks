import { isPrivateHostname, isSafeWebhookUrl } from "@/lib/security/url-safety"

describe("webhook URL safety", () => {
  it.each([
    "https://localhost/hook",
    "https://127.0.0.1/hook",
    "https://10.0.0.5/hook",
    "https://169.254.169.254/latest/meta-data",
    "https://172.16.0.1/hook",
    "https://192.168.1.10/hook",
    "https://100.64.0.1/hook",
    "https://[::1]/hook",
    "https://[::ffff:7f00:1]/hook",
    "https://[::ffff:169.254.169.254]/hook",
    "https://[fc00::1]/hook",
    "https://[fe80::1]/hook",
    "https://service.internal/hook",
    "https://printer.local/hook",
    "http://localhost./hook",
  ])("rejects internal or special-use destination %s", (url) => {
    expect(isSafeWebhookUrl(url)).toBe(false)
  })

  it.each([
    "https://example.com/hook",
    "https://api.merchant.test/webhooks",
    "http://203.0.114.10/hook",
  ])("allows public destination %s", (url) => {
    expect(isSafeWebhookUrl(url)).toBe(true)
  })

  it("rejects non-HTTP schemes and embedded credentials", () => {
    expect(isSafeWebhookUrl("file:///etc/passwd")).toBe(false)
    expect(isSafeWebhookUrl("gopher://example.com/")).toBe(false)
    expect(isSafeWebhookUrl("https://user:pass@example.com/hook")).toBe(false)
    expect(isPrivateHostname("")).toBe(true)
  })
})
