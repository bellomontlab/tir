import { expect, test, type Page } from "./fixtures";

type Named = { id: number; name: string };

async function postJson<T>(page: Page, url: string, data: unknown): Promise<T> {
  const response = await page.request.post(url, { data });
  expect(response.ok(), `POST ${url} answered ${response.status()}`).toBeTruthy();
  return response.json();
}

async function getJson<T>(page: Page, url: string): Promise<T> {
  const response = await page.request.get(url);
  expect(response.ok(), `GET ${url} answered ${response.status()}`).toBeTruthy();
  return response.json();
}

// The vulnerability page must not crash when the API has nothing for it: a missing
// vulnerability answers 404 and a caller without a role on the boundary answers 403.
test("a vulnerability that cannot be loaded shows an error page", async ({
  userPage,
  adminPage,
}) => {
  const stamp = Date.now();
  const company = await postJson<Named>(userPage, "/api/tiers/create", {
    name: `E2E Vuln Company ${stamp}`,
    parentId: null,
  });
  let boundary: Named | undefined;

  try {
    const [classifications, rmfVersions, libraries] = await Promise.all([
      getJson<Named[]>(userPage, "/api/boundaries/listClassification"),
      getJson<Named[]>(userPage, "/api/boundaries/listRMFVersions"),
      getJson<Named[]>(userPage, "/api/stigLibrary"),
    ]);
    expect(
      rmfVersions.length,
      "the instance needs a policy document with controls",
    ).toBeGreaterThan(0);
    boundary = await postJson<Named>(userPage, "/api/boundaries/create", {
      name: `E2E Vuln Boundary ${stamp}`,
      StigLibraryId: libraries[0]?.id ?? null,
      TierId: company.id,
      ClassificationId: classifications[0].id,
      caveats: "",
      PolicyDocumentId: rmfVersions[0].id,
    });
    const missingVuln = `/company-boundary/${boundary.id}/VulnView/999999`;

    const notFound = await userPage.goto(missingVuln);
    expect(notFound?.status()).toBe(404);
    await expect(userPage.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(userPage.getByText("Vulnerability not found.")).toBeVisible();

    const forbidden = await adminPage.goto(missingVuln);
    expect(forbidden?.status()).toBe(403);
    await expect(adminPage.getByRole("heading", { name: "403" })).toBeVisible();
    await expect(adminPage.getByText("Insufficient Permissions.")).toBeVisible();
  } finally {
    if (boundary)
      await userPage.request.post("/api/boundaries/delete", { data: { id: boundary.id } });
    await userPage.request.post("/api/tiers/remove", { data: { id: company.id } });
  }
});
