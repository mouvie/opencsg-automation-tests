import { expect, type BrowserContext, type Route, test } from "@playwright/test";

const createdAt = "2026-06-03T08:00:00Z";

const users = [
  {
    id: "u-local",
    name: "Local Tester",
    handle: "tester",
    role: "admin",
    avatar: "LT",
    accent_hex: "#2563eb",
  },
  {
    id: "u-manager",
    name: "Manager",
    handle: "manager",
    role: "manager",
    avatar: "MG",
    accent_hex: "#059669",
  },
];

const room = {
  id: "room-automation",
  title: "Automation Room",
  description: "Interview smoke test workspace",
  is_direct: false,
  members: ["u-local", "u-manager"],
  messages: [
    {
      id: "msg-1",
      sender_id: "u-manager",
      content: "Ready for the interview automation smoke test.",
      created_at: createdAt,
    },
  ],
};

const directMessage = {
  id: "dm-manager",
  title: "Manager",
  is_direct: true,
  members: ["u-local", "u-manager"],
  messages: [],
};

const managerAgent = {
  id: "u-manager",
  name: "Manager",
  handle: "manager",
  role: "manager",
  status: "running",
  provider: "api",
  model_id: "mock-model",
  profile_complete: true,
  runtime_kind: "picoclaw_sandbox",
  type: "normal",
};

const managerProfile = {
  provider: "api",
  model_id: "mock-model",
  profile_complete: true,
  runtime_kind: "picoclaw_sandbox",
};

const hubTemplates = [
  {
    id: "qa-worker",
    name: "QA Worker",
    role: "worker",
    description: "Runs smoke and regression checks.",
    image: "opencsg-registry.cn-beijing.cr.aliyuncs.com/opencsghq/picoclaw:local",
    runtime_kind: "picoclaw_sandbox",
    source: { name: "official", kind: "remote" },
    updated_at: createdAt,
    workspace: { kind: "template", entries: [] },
  },
];

test.beforeEach(async ({ context, page }) => {
  await page.addInitScript(() => {
    class MockMessagePort extends EventTarget {
      close() {}
      postMessage() {}
      start() {}
    }

    class MockSharedWorker {
      port = new MockMessagePort();
    }

    Object.defineProperty(window, "SharedWorker", {
      configurable: true,
      value: MockSharedWorker,
    });

    window.localStorage.setItem("csgclaw.im.locale", "en");
    window.localStorage.setItem(
      "csgclaw.im.workspaceGroupsCollapsed",
      JSON.stringify({ rooms: false, "direct-messages": false, threads: false }),
    );
  });
  await mockWorkspaceApi(context);
});

test("renders the mocked IM workspace and switches core sections", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");

  await expect(main.getByText("Automation Room")).toBeVisible();
  await expect(main.getByText("Ready for the interview automation smoke test.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Messages" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Agents" }).click();
  await expect(page.getByText("Manager").first()).toBeVisible();
  await expect(main.getByRole("heading", { name: /local computer/i })).toBeVisible();

  await page.getByRole("tab", { name: "Hub" }).click();
  await expect(page.getByRole("heading", { name: "Hub" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "QA Worker" }).first()).toBeVisible();
});

test("sends a room message through the composer", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");

  const editor = page.getByLabel("Type a message and use @ to mention members");
  await editor.fill("Run the API automation checklist");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(main.getByText("Run the API automation checklist")).toBeVisible();
  await expect(editor).toBeEmpty();
});

async function mockWorkspaceApi(context: BrowserContext) {
  await context.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204 });
      return;
    }

    if (path === "/api/v1/events") {
      await route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream" },
        body: "retry: 10000\n\n",
      });
      return;
    }

    if (path === "/api/v1/bootstrap") {
      await fulfillJSON(route, {
        current_user_id: "u-local",
        users,
        rooms: [room, directMessage],
      });
      return;
    }

    if (path === "/api/v1/config/bootstrap") {
      await fulfillJSON(route, {
        runtime_kind: "picoclaw_sandbox",
        supported_runtime_kinds: ["picoclaw_sandbox", "openclaw_sandbox"],
        runtime_default_images: {
          picoclaw_sandbox: "opencsg-registry.cn-beijing.cr.aliyuncs.com/opencsghq/picoclaw:local",
        },
        show_upgrade: false,
      });
      return;
    }

    if (path === "/api/v1/agents/u-manager/profile") {
      await fulfillJSON(route, managerProfile);
      return;
    }

    if (path === "/api/v1/channels/csgclaw/bots") {
      await fulfillJSON(route, [managerAgent]);
      return;
    }

    if (path === "/api/v1/agents/image-candidates") {
      await fulfillJSON(route, ["opencsg-registry.cn-beijing.cr.aliyuncs.com/opencsghq/picoclaw:local"]);
      return;
    }

    if (path === "/api/v1/hub/templates") {
      await fulfillJSON(route, hubTemplates);
      return;
    }

    if (path === "/api/v1/hub/templates/qa-worker") {
      await fulfillJSON(route, hubTemplates[0]);
      return;
    }

    if (path === "/api/v1/version") {
      await fulfillJSON(route, { version: "0.0.0-e2e" });
      return;
    }

    if (path === "/api/v1/upgrade/status") {
      await fulfillJSON(route, {
        checking: false,
        current_version: "0.0.0-e2e",
        latest_version: "0.0.0-e2e",
        update_available: false,
        upgrading: false,
      });
      return;
    }

    if (path === "/api/v1/tasks") {
      await fulfillJSON(route, []);
      return;
    }

    if (path === "/api/v1/messages" && request.method() === "POST") {
      const payload = request.postDataJSON() as { content?: string; sender_id?: string };
      await fulfillJSON(route, {
        id: "msg-created",
        sender_id: payload.sender_id || "u-local",
        content: payload.content || "",
        created_at: createdAt,
      });
      return;
    }

    await fulfillJSON(route, {});
  });
}

async function fulfillJSON(route: Route, json: unknown) {
  await route.fulfill({
    status: 200,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(json),
  });
}
