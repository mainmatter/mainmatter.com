/* global document, localStorage, MouseEvent, sessionStorage, window */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");
const puppeteer = require("puppeteer-core");

const production = "https://mainmatter.com";
const preview = "https://deploy-preview-123--mainmatter.netlify.app";
const localhost = "http://localhost";
const overview = "/training/rust/";
const detail = "/training/c-to-rust/";
const consentKey = "stcm.consent.analytics-posthog";
const deadlineKey = "mainmatter.posthog.testUntil";
const preferences = "[data-cookie-settings]";
const close = ".stcm-modal-close";
const analytics = "#consent-analytics";
const save = ".stcm-modal-save";
const bannerSettings = ".stcm-preferences-button";
const accept = ".stcm-accept-all";
const privateEmail = "synthetic-private@example.invalid";
const overviewTeam = '#custom-workshops a[href*="source=rust-workshops"]';
const generalTeam = '.workshop-detail__more-workshops-cta a[href*="source=rust-workshop-detail"]';
const detailLink =
  '[data-workshop-card="c-to-rust"] a[data-workshop-detail-link="overview_card_cta"]';
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type",
};
let browser;

before(async () => {
  const executablePath =
    process.env.CHROME_PATH ||
    (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "/usr/bin/google-chrome");
  browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      "--disable-background-networking",
      "--no-proxy-server",
      "--disable-blink-features=AutomationControlled",
      // Unlike a DevTools override, the launch user agent survives native pagehide.
      "--user-agent=Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      "--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND",
    ],
  });
});
after(() => browser?.close());

async function fixture(t) {
  const context = await browser.createBrowserContext();
  const events = [];
  const failures = [];
  const responses = [];
  const held = new Set();
  const sdkRequests = [];
  const posthogRequests = [];
  const errors = [];
  const forms = [];
  let holdNextSdk;
  let heldEvents = [];
  let failEvent;
  let formStatus = 200;

  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
    assert.deepEqual([...new Set(posthogRequests)], events.length ? ["/i/v0/e/"] : []);
  });

  async function createPage() {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    page.setDefaultNavigationTimeout(7000);
    const network = await page.createCDPSession();
    await network.send("Network.enable", { maxPostDataSize: 128 * 1024 });
    network.on("Network.requestWillBeSent", ({ request, requestId }) => {
      if (!request.url.startsWith("https://eu.i.posthog.com/") || request.method !== "POST") return;
      try {
        const parts = request.postDataEntries?.map(part => Buffer.from(part.bytes, "base64"));
        const body = request.postData || Buffer.concat(parts || []).toString();
        events.push({ ...JSON.parse(body), bodyBytes: Buffer.byteLength(body), requestId, page });
      } catch (error) {
        errors.push(error.message);
      }
    });
    network.on("Network.loadingFailed", result => {
      if (result.canceled) failures.push({ page, requestId: result.requestId });
    });
    await page.setRequestInterception(true);
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", async request => {
      const url = new URL(request.url());
      const method = request.method();
      try {
        if (url.protocol === "data:") return await request.continue();
        if (url.hostname.endsWith(".posthog.com")) {
          posthogRequests.push(url.pathname);
          const event =
            method === "POST"
              ? JSON.parse(request.postData() || (await request.fetchPostData()))
              : undefined;
          if (event && heldEvents.includes(event.event)) {
            held.add(event.uuid);
            return;
          }
          const status =
            method === "OPTIONS" ? 204 : failEvent && event?.event === failEvent ? 503 : 200;
          await request.respond({
            status,
            headers: cors,
            contentType: "application/json",
            body: method === "OPTIONS" ? undefined : '{"status":1}',
          });
          if (event) responses.push({ uuid: event.uuid, status });
          return;
        }
        if (url.hostname === "hooks.mainmatter.com") {
          if (method !== "OPTIONS") forms.push(url.pathname);
          return await request.respond({
            status: method === "OPTIONS" ? 204 : formStatus,
            headers: cors,
          });
        }
        if (![production, preview, localhost].includes(url.origin)) return await request.abort();
        if (["image", "font", "media"].includes(request.resourceType()))
          return await request.abort();

        if (url.pathname === "/assets/js/posthog.js") {
          sdkRequests.push(page);
          if (holdNextSdk) {
            const waitForRelease = holdNextSdk;
            holdNextSdk = undefined;
            await waitForRelease;
          }
        }
        const relative = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
        const ext = path.extname(relative);
        const dir =
          url.origin !== production && ext === ".html" && process.env.POSTHOG_PREVIEW_DIST
            ? process.env.POSTHOG_PREVIEW_DIST
            : "dist";
        const file = await fs.readFile(path.join(dir, relative));
        const body =
          url.origin !== production && ext === ".html" && dir === "dist"
            ? file.toString().replace(/\sdata-posthog-production(?:="")?/g, "")
            : file;
        return await request.respond({
          status: 200,
          contentType: { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[ext],
          body,
        });
      } catch (error) {
        if (error.code === "ENOENT") return request.respond({ status: 404 }).catch(() => {});
        // An intercepted request can disappear on navigation, abort, or teardown.
        if (!/Invalid InterceptionId|Target closed|Session closed/.test(error.message)) {
          errors.push(error.message);
        }
      }
    });
    return page;
  }

  return {
    createPage,
    sdkRequests,
    events,
    forms,
    holdEvent(...names) {
      heldEvents = names;
    },
    failEvent(name) {
      failEvent = name;
    },
    formStatus(status) {
      formStatus = status;
    },
    holdSdk() {
      let release;
      holdNextSdk = new Promise(resolve => {
        release = resolve;
      });
      return release;
    },
    captured(name, page) {
      return events.filter(event => event.event === name && (!page || event.page === page));
    },
    canceled(event) {
      return (
        held.has(event.uuid) &&
        failures.some(
          failure => failure.page === event.page && failure.requestId === event.requestId
        )
      );
    },
    responded(event, status) {
      return responses.some(response => response.uuid === event.uuid && response.status === status);
    },
  };
}

async function until(predicate, description) {
  const deadline = Date.now() + 7000;
  do {
    const result = await predicate();
    if (result) return result;
    await delay(25);
  } while (Date.now() < deadline);
  assert.fail(description);
}

async function goto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#stcm-wrapper");
}

async function click(page, selector) {
  await page.waitForSelector(selector, { visible: true });
  await page.$eval(selector, element => element.click());
}

async function revoke(page) {
  await click(page, preferences);
  assert.equal(await page.$eval(analytics, element => element.checked), true);
  await click(page, analytics);
  await click(page, save);
}

async function trackingStorage(page) {
  return page.evaluate(() => {
    const keys = [...Object.keys(localStorage), ...Object.keys(sessionStorage)];
    return keys
      .filter(key => key.includes("posthog") || key.startsWith("ph_"))
      .filter(key => key !== "stcm.consent.analytics-posthog");
  });
}

async function detailClick(page) {
  await page.$eval(detailLink, element => {
    element.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
  });
}

async function goVia(page, selector) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    click(page, selector),
  ]);
  await page.waitForSelector("#stcm-wrapper");
}

test("fresh consent and a named dialog with keyboard focus management", async t => {
  const mock = await fixture(t);
  const page = await mock.createPage();
  await goto(page, production + overview);
  await page.evaluate(() => {
    localStorage.setItem("stcm.consent.analytics", "true");
    localStorage.setItem("stcm.hasConsented", "true");
  });
  await goto(page, production + overview);
  assert.equal(mock.sdkRequests.length, 0);
  assert.equal(mock.events.length, 0);

  await page.waitForSelector(bannerSettings, { visible: true });
  await page.focus(bannerSettings);
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="dialog"]', { visible: true });
  const tree = JSON.stringify(await page.accessibility.snapshot({ interestingOnly: false }));
  assert.match(tree, /"role":"dialog","name":"Customize your preferences"/);
  assert.match(tree, /"role":"checkbox","name":"Analytics"/);
  assert.match(tree, /"role":"checkbox","name":"Marketing"/);
  assert.equal(await page.$eval(close, el => el === document.activeElement), true);
  assert.equal(await page.$eval("main", el => el.inert), true);
  await page.keyboard.down("Shift");
  await page.keyboard.press("Tab");
  await page.keyboard.up("Shift");
  assert.equal(
    await page.$eval(".stcm-modal-reject-all", el => el === document.activeElement),
    true
  );
  await page.keyboard.press("Tab");
  assert.equal(await page.$eval(close, el => el === document.activeElement), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.$eval(bannerSettings, el => el === document.activeElement), true);
  assert.equal(await page.$eval("main", el => el.inert), false);
  await click(page, bannerSettings);
  await click(page, save);
  assert.equal(await page.$eval(preferences, el => el === document.activeElement), true);
  assert.equal(mock.sdkRequests.length, 0);

  await page.evaluate(() => localStorage.clear());
  await goto(page, production + overview);
  await click(page, accept);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), consentKey), "true");
  await until(() => mock.captured("$pageview")[0], "Accept all should grant PostHog");
  await click(page, preferences);
  await page.keyboard.press("Escape");
  assert.equal(await page.$eval(preferences, el => el === document.activeElement), true);
});

test("withdrawal aborts pending requests in both tabs and never retries a 503", async t => {
  const mock = await fixture(t);
  const first = await mock.createPage();
  await goto(first, production + overview);
  await click(first, accept);
  const initial = await until(() => mock.captured("$pageview", first)[0], "First pageview");
  const second = await mock.createPage();
  await goto(second, production + overview);
  await until(() => mock.captured("$pageview", second)[0], "Second pageview");
  assert.ok((await trackingStorage(first)).some(key => key.endsWith("_window_id")));
  assert.ok((await trackingStorage(second)).some(key => key.endsWith("_window_id")));

  mock.failEvent("workshop_filter_changed");
  await first.select("[data-workshop-level]", "Beginner");
  const failed = await until(
    () => mock.captured("workshop_filter_changed")[0],
    "Request attempted"
  );
  await until(() => mock.responded(failed, 503), "Mock server returned 503");
  mock.holdEvent("workshop_detail_clicked");
  await detailClick(first);
  await detailClick(second);
  const pending = await until(() => {
    const events = mock.captured("workshop_detail_clicked");
    return events.length === 2 && events;
  }, "Requests pending in both tabs");

  await first.bringToFront();
  await revoke(first);
  await until(() => pending.every(mock.canceled), "Browser aborted requests from both tabs");
  assert.equal(await first.evaluate(key => localStorage.getItem(key), consentKey), "false");
  assert.deepEqual(await trackingStorage(first), []);
  assert.deepEqual(await trackingStorage(second), []);
  assert.equal(await first.evaluate(() => document.cookie.includes("ph_")), false);
  await detailClick(second);
  await delay(4500); // Longer than the installed SDK's first retry delay.
  assert.equal(mock.captured("workshop_filter_changed").length, 1);
  assert.equal(mock.captured("workshop_detail_clicked").length, 2);

  await click(first, preferences);
  await click(first, analytics);
  await click(first, save);
  mock.holdEvent();
  await detailClick(first);
  const fresh = await until(() => mock.captured("workshop_detail_clicked")[2], "Fresh consent");
  assert.notEqual(fresh.distinct_id, initial.distinct_id);
  assert.notEqual(fresh.properties.$session_id, initial.properties.$session_id);
});

test("withdrawal while the SDK is loading leaves no requests or tracking storage", async t => {
  const mock = await fixture(t);
  const page = await mock.createPage();
  const release = mock.holdSdk();
  await goto(page, production + overview);
  await click(page, accept);
  await until(() => mock.sdkRequests.length === 1, "SDK loading");
  await revoke(page);
  release();
  await page.evaluate(() => import("/assets/js/posthog.js").then(() => {}));
  assert.deepEqual(mock.events, []);
  assert.deepEqual(await trackingStorage(page), []);
});

test("localhost and preview opt-in expires and aborts pending test requests", async t => {
  const mock = await fixture(t);
  const page = await mock.createPage();
  for (const origin of [localhost, preview]) {
    await goto(page, origin + overview);
    assert.equal(await page.$eval("body", el => el.hasAttribute("data-posthog-production")), false);
    assert.equal(await page.$(analytics), null);
  }
  assert.equal(mock.sdkRequests.length, 0);
  await page.evaluate(key => sessionStorage.setItem(key, String(Date.now() + 4000)), deadlineKey);
  await goto(page, preview + overview);
  await click(page, accept);
  const first = await until(() => mock.captured("$pageview")[0], "Test mode pageview");
  assert.equal(first.properties.environment, "test");
  await goVia(page, detailLink);
  const second = await until(() => mock.captured("$pageview")[1], "Test mode detail pageview");
  assert.equal(second.distinct_id, first.distinct_id);
  assert.equal(second.properties.$session_id, first.properties.$session_id);
  await goto(page, preview + overview);
  mock.holdEvent("workshop_detail_clicked");
  await detailClick(page);
  const pending = await until(
    () => mock.captured("workshop_detail_clicked")[1],
    "Test request held"
  );
  await until(() => mock.canceled(pending), "Expiry aborted the request");
  assert.deepEqual(await trackingStorage(page), []);
  await detailClick(page);
  assert.equal(mock.captured("workshop_detail_clicked").length, 2);
  await goto(page, preview + overview);
  assert.equal(await page.$(analytics), null);
  assert.equal(mock.sdkRequests.length, 3);
});

test("pageleave and heatmap reach the mock server during native navigation", async t => {
  const events = [];
  // A loopback receiver can observe requests after the source document is dismissed.
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, origin);
    if (request.method === "POST" && url.pathname === "/i/v0/e/") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      events.push({ ...JSON.parse(body), bodyBytes: body.length });
      response.writeHead(200, { "content-type": "application/json" }).end('{"status":"Ok"}');
      return;
    }

    const route = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
    const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[
      path.extname(route)
    ];
    if (!type || request.method !== "GET") return response.writeHead(404).end();
    try {
      let body = await fs.readFile(path.join("dist", route));
      if (route === "/assets/js/posthog.js") {
        body = body.toString().replace("https://eu.i.posthog.com", origin);
      }
      response.writeHead(200, { "content-type": type }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const context = await browser.createBrowserContext();
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.setDefaultNavigationTimeout(7500);
  const overviewUrl = origin + overview;
  await goto(page, overviewUrl);
  await page.evaluate(
    key => sessionStorage.setItem(key, String(Date.now() + 60 * 1000)),
    deadlineKey
  );
  await goto(page, overviewUrl + "?private=" + privateEmail + "#private-fragment");
  await click(page, accept);
  const initial = await until(
    () => events.find(event => event.event === "$pageview"),
    "Mock server received overview pageview"
  );

  await page.evaluate(() => {
    document.body.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: 23, clientY: 37 })
    );
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.click(detailLink),
  ]);
  assert.equal(new URL(page.url()).pathname, detail);
  const leave = await until(
    () =>
      events.find(event => event.event === "$pageleave" && event.properties.$pathname === overview),
    "Mock server received the native overview pageleave"
  );
  const heatmap = await until(
    () => events.find(event => event.event === "$$heatmap"),
    "Mock server received the overview heatmap"
  );

  for (const event of [leave, heatmap]) {
    assert.ok(event.bodyBytes < 64 * 1024);
    assert.equal(event.properties.$current_url, overviewUrl);
    assert.equal(event.properties.$session_id, initial.properties.$session_id);
    assert.equal(event.properties.environment, "test");
  }
  assert.equal(leave.properties.$prev_pageview_pathname, overview);
  assert.ok(Number.isFinite(leave.properties.$prev_pageview_duration));
  assert.deepEqual(Object.keys(heatmap.properties.$heatmap_data), [overviewUrl]);
  assert.ok(heatmap.properties.$heatmap_data[overviewUrl].some(point => point.type === "click"));
  assert.doesNotMatch(JSON.stringify(heatmap.properties), /synthetic-private|private-fragment/);
});

test(
  "oversized heatmap is dropped by the browser's keepalive limit",
  { timeout: 10000 },
  async t => {
    const mock = await fixture(t);
    const page = await mock.createPage();
    await goto(page, production + overview);
    await click(page, accept);
    await until(() => {
      const view = mock.captured("$pageview")[0];
      return view && mock.responded(view, 200);
    }, "Overview pageview delivered");

    const attempted = await page.evaluate(async () => {
      const nativeFetch = window.fetch;
      return await new Promise(resolve => {
        window.fetch = (url, options) => {
          const request = nativeFetch(url, options);
          if (
            new URL(url, window.location.href).hostname === "eu.i.posthog.com" &&
            JSON.parse(options.body).event === "$$heatmap"
          ) {
            const bytes = new TextEncoder().encode(options.body).length;
            request.then(
              () => resolve({ bytes, failed: false }),
              () => resolve({ bytes, failed: true })
            );
          }
          return request;
        };
        // Fill the heatmap buffer using browser events. Long coordinates make its JSON exceed 64 KiB.
        for (let point = 0; point < 1000; point++) {
          document.body.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              clientX: -2e9,
              clientY: -2e9,
            })
          );
        }
      }).finally(() => {
        window.fetch = nativeFetch;
      });
    });
    assert.ok(attempted.bytes > 64 * 1024);
    assert.equal(attempted.failed, true);
    assert.equal(
      mock.captured("$$heatmap").some(event => mock.responded(event, 200)),
      false
    );
  }
);

test("withdrawal aborts pending pageleave and heatmap and discards buffered points", async t => {
  const mock = await fixture(t);
  const page = await mock.createPage();
  await goto(page, production + overview);
  await click(page, accept);
  await until(() => mock.captured("$pageview")[0], "Overview pageview");

  mock.holdEvent("$pageleave", "$$heatmap");
  await page.evaluate(() => {
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 23 }));
    // Trigger the browser lifecycle handlers while the document remains available to withdraw.
    window.dispatchEvent(new Event("beforeunload"));
    window.dispatchEvent(new Event("pagehide"));
  });
  const pending = await until(() => {
    const leave = mock.captured("$pageleave")[0];
    const heatmap = mock.captured("$$heatmap")[0];
    return leave && heatmap && [leave, heatmap];
  }, "Pageleave and heatmap are pending");

  await page.evaluate(() => {
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 91 }));
  });
  await revoke(page);
  await until(() => pending.every(mock.canceled), "Browser aborted pageleave and heatmap");
  assert.deepEqual(await trackingStorage(page), []);

  mock.holdEvent();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("beforeunload"));
    window.dispatchEvent(new Event("pagehide"));
  });
  await click(page, preferences);
  await click(page, analytics);
  await click(page, save);
  await page.evaluate(() => {
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 53 }));
    window.dispatchEvent(new Event("beforeunload"));
  });
  const fresh = await until(() => mock.captured("$$heatmap")[1], "Heatmap after a fresh grant");
  await until(() => mock.responded(fresh, 200), "Mock server received the fresh heatmap");
  const points = fresh.properties.$heatmap_data[production + overview];
  assert.ok(points.some(point => point.x === 53));
  assert.ok(points.every(point => point.x !== 91));
  assert.equal(mock.captured("$pageleave").length, 1);
  assert.equal(mock.captured("$$heatmap").length, 2);
});

async function submit(page, selector, expected) {
  await page.$eval(
    selector,
    (form, address) => {
      form.elements.namedItem("name").value = "Synthetic name";
      form.elements.namedItem("email").value = address;
      const referral = form.elements.namedItem("referral_source");
      if (referral) referral.value = "private referral sentinel";
      form.requestSubmit();
    },
    privateEmail
  );
  await page.waitForSelector(`${selector}[data-status="${expected}"]`);
}

test("workshop navigation, intent, and successful enquiries keep correct attribution", async t => {
  const mock = await fixture(t);
  const page = await mock.createPage();
  await goto(page, production + overview + "?private=" + privateEmail);
  await click(page, accept);
  const first = await until(() => mock.captured("$pageview")[0], "Overview pageview");
  assert.equal(first.properties.$current_url, production + overview);
  assert.ok(first.distinct_id);
  assert.ok(first.properties.$session_id);

  await page.select("[data-workshop-level]", "Beginner");
  const filter = await until(() => mock.captured("workshop_filter_changed")[0], "Filter event");
  assert.equal(filter.properties.filter, "level");
  assert.equal(filter.properties.level, "beginner");
  await click(page, "[data-workshop-level]");
  await until(() => mock.captured("$autocapture")[0], "Allowed autocapture on the overview");
  const autocaptures = mock.captured("$autocapture").length;

  for (const teamLink of [overviewTeam, generalTeam]) {
    const expectedSource =
      teamLink === overviewTeam ? "rust_workshops_overview" : "rust_workshop_detail_general";
    if (teamLink === generalTeam) {
      const viewsBeforeOverview = mock.captured("$pageview").length;
      await goto(page, production + overview);
      await until(
        () => mock.captured("$pageview").length > viewsBeforeOverview,
        "Overview SDK ready before clicking the workshop link"
      );
      const viewsBeforeDetail = mock.captured("$pageview").length;
      await goVia(page, detailLink);
      assert.equal(new URL(page.url()).pathname, detail);
      await until(
        () => mock.captured("$pageview").length > viewsBeforeDetail,
        "Detail SDK ready before clicking the team CTA"
      );
      const navigationClick = await until(
        () => mock.captured("workshop_detail_clicked")[0],
        "Click request sent during navigation"
      );
      await until(
        () => mock.responded(navigationClick, 200),
        "Mock server received the navigation click"
      );
      assert.equal(navigationClick.properties.workshop_slug, "c-to-rust");
    }
    const viewsBeforeContact = mock.captured("$pageview").length;
    await goVia(page, teamLink);
    await until(
      () => mock.captured("$pageview").length > viewsBeforeContact,
      "Contact SDK ready before typing in the form"
    );
    const form = "[data-rust-training-contact]";
    await page.type(form + ' input[name="name"]', "Synthetic");
    if (teamLink === overviewTeam) {
      mock.formStatus(503);
      await submit(page, form, "error");
      assert.equal(mock.captured("workshop_contact_succeeded").length, 0);
      await click(page, form + " [data-reset-form]");
      await page.select(form + ' select[name="service"]', "Training");
      mock.formStatus(200);
    }
    await submit(page, form, "success");
    for (const name of ["workshop_contact_started", "workshop_contact_succeeded"]) {
      const event = await until(
        () => mock.captured(name).find(item => item.properties.source === expectedSource),
        `${name} attributed to ${expectedSource}`
      );
      assert.equal(Object.hasOwn(event.properties, "workshop_slug"), false);
    }
  }

  await goto(page, production + "/contact/?service=Training");
  await submit(page, "[data-rust-training-contact]", "success");
  assert.equal(mock.captured("workshop_contact_succeeded").length, 2);

  const viewsBeforeDetail = mock.captured("$pageview").length;
  await goto(page, production + detail);
  await until(
    () => mock.captured("$pageview").length > viewsBeforeDetail,
    "Detail SDK ready before typing in the form"
  );
  const detailForm = "[data-workshop-contact]";
  await page.type(detailForm + ' input[name="name"]', "Synthetic");
  await submit(page, detailForm, "success");
  const specific = await until(
    () => mock.captured("workshop_contact_succeeded")[2],
    "Specific enquiry"
  );
  assert.equal(specific.properties.workshop_slug, "c-to-rust");
  assert.equal(specific.properties.source, "workshop_detail");
  await page.$eval("#workshop-tickets", section => {
    // Workshop dates rotate. Exercise the same marker the ticket template renders.
    const link = document.createElement("a");
    link.href = "https://www.tickettailor.com/events/mock?private=checkout-sentinel";
    link.dataset.workshopTicket = "2027-01-19";
    section.append(link);
    link.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
  });
  const checkout = await until(
    () => mock.captured("workshop_ticket_checkout_clicked")[0],
    "Ticket click"
  );
  assert.equal(checkout.properties.workshop_slug, "c-to-rust");
  assert.equal(checkout.properties.occurrence_start, "2027-01-19");

  assert.equal(mock.forms.length, 5);
  assert.equal(mock.captured("workshop_contact_started").length, 3);
  assert.equal(mock.captured("workshop_team_cta_clicked").length, 2);
  assert.equal(mock.captured("$autocapture").length, autocaptures);
  for (const { page: sender, ...event } of mock.events) {
    assert.equal(sender, page);
    assert.equal(event.properties.environment, "production");
    assert.equal(event.properties.$process_person_profile, false);
    assert.equal(event.distinct_id, first.distinct_id);
    assert.equal(event.properties.$session_id, first.properties.$session_id);
    assert.doesNotMatch(
      JSON.stringify(event),
      /synthetic-private|private referral|checkout-sentinel/
    );
  }
});
