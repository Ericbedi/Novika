import { describe, expect, it, vi } from "vitest";
import { handleMcpMessage, listTools, compact, type McpContext } from "./handler";
import { MCP_TOOLS, toolJsonSchema } from "./registry";
import { generateMcpKey, hashMcpKey, looksLikeMcpKey } from "./keys";

const ctx = (mode: "read" | "write", data: any = { success: true, orders: [] }): McpContext & { rpc: ReturnType<typeof vi.fn> } => ({
  slug: "kelio", mode, storeName: "Kelio", rpc: vi.fn(async () => ({ data, error: null })),
}) as any;

describe("registre", () => {
  it("noms uniques, schémas JSON valides, aucune suppression", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of MCP_TOOLS) {
      expect(toolJsonSchema(t).type).toBe("object");
      expect(t.name).not.toMatch(/delete|remove_|drop/);
    }
  });
  it("le mode lecture ne propose aucun outil de modification", () => {
    expect(listTools("read").every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(listTools("write").length).toBeGreaterThan(listTools("read").length);
  });
});

describe("clés", () => {
  it("génère une clé reconnaissable, hash stable", () => {
    const k = generateMcpKey();
    expect(looksLikeMcpKey(k)).toBe(true);
    expect(hashMcpKey(k)).toBe(hashMcpKey(k));
    expect(hashMcpKey(k)).toHaveLength(64);
    expect(looksLikeMcpKey("nvk_court")).toBe(false);
  });
});

describe("protocole", () => {
  it("initialize puis tools/list", async () => {
    const c = ctx("read");
    const init: any = await handleMcpMessage({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, c);
    expect(init.result.serverInfo.name).toBe("novika-kelio");
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list: any = await handleMcpMessage({ id: 2, method: "tools/list" }, c);
    expect(list.result.tools.length).toBe(listTools("read").length);
    expect(await handleMcpMessage({ method: "notifications/initialized" }, c)).toBeNull();
  });

  it("appelle la fonction avec la bonne boutique et filtre les commandes", async () => {
    const c = ctx("read", { success: true, orders: [{ order_number: "A1", status: "pending", created_at: "2026-11-01" }, { order_number: "A2", status: "delivered", created_at: "2026-11-02" }] });
    const r: any = await handleMcpMessage({ id: 3, method: "tools/call", params: { name: "list_orders", arguments: { status: "pending" } } }, c);
    expect(c.rpc).toHaveBeenCalledWith("orders_list_server", { p_shop_slug: "kelio" });
    const body = JSON.parse(r.result.content[0].text);
    expect(body.total).toBe(1);
    expect(body.orders[0].order_number).toBe("A1");
  });

  it("refuse une modification en lecture seule, sans appeler la base", async () => {
    const c = ctx("read");
    const r: any = await handleMcpMessage({ id: 4, method: "tools/call", params: { name: "set_order_status", arguments: { order_number: "A1", status: "confirmed" } } }, c);
    expect(r.result.isError).toBe(true);
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it("modification autorisée : paramètres validés, action journalisée", async () => {
    const c = ctx("write", { success: true, status: "confirmed" });
    const r: any = await handleMcpMessage({ id: 5, method: "tools/call", params: { name: "set_order_status", arguments: { order_number: "A1", status: "confirmed" } } }, c);
    expect(r.result.isError).toBeUndefined();
    expect(c.rpc).toHaveBeenCalledWith("order_set_status_server", expect.objectContaining({ p_shop_slug: "kelio", p_order_number: "A1", p_status: "confirmed", p_actor: "Claude (connecteur)" }));
    expect(c.rpc).toHaveBeenCalledWith("mcp_log_server", expect.objectContaining({ p_tool: "set_order_status", p_ok: true }));
  });

  it("rejette des paramètres invalides", async () => {
    const c = ctx("write");
    const r: any = await handleMcpMessage({ id: 6, method: "tools/call", params: { name: "adjust_stock", arguments: { product_id: "pas-un-uuid", mode: "set", quantity: -4 } } }, c);
    expect(r.result.isError).toBe(true);
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it("méthode inconnue → erreur JSON-RPC", async () => {
    const r: any = await handleMcpMessage({ id: 7, method: "bidon" }, ctx("read"));
    expect(r.error.code).toBe(-32601);
  });

  it("masque les textes très longs (images encodées)", () => {
    const out: any = compact({ img: "x".repeat(5000), n: 3 });
    expect(out.img.length).toBeLessThan(200);
    expect(out.n).toBe(3);
  });
});
