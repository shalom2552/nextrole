import { type CustomFieldDefinition, copy, type Option } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

async function request<T>(method: "GET" | "POST", url: string, payload?: object): Promise<T> {
  const response = await testApp.app.inject({ method, url, payload });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const fields = () => request<CustomFieldDefinition[]>("GET", "/api/custom-fields?entityType=applications");

test("an Application holds its Salary, Source and Referred by in the preinstalled fields", async () => {
  const byLabel = new Map((await fields()).map((field) => [field.label, field]));
  const id = (label: string) => byLabel.get(label)?.id as string;
  const source = byLabel.get("Source");
  const referral = (await request<Option[]>("GET", `/api/option-lists/${source?.kind === "list" ? source.list : ""}`))[0]?.id;
  const acme = (await request<{ data: { id: string } }>("POST", "/api/entities/organizations", { name: "Acme" })).data.id;
  const dana = (await request<{ data: { id: string } }>("POST", "/api/entities/contacts", { name: "Dana" })).data.id;
  const values = { [id("Salary")]: { amount: 9500, period: "month" }, [id("Source")]: referral, [id(copy.starter.fields.referrer)]: dana };

  const { data } = await request<{ data: { values: Record<string, unknown> } }>("POST", "/api/entities/applications", { organization: acme, ...values });

  expect(data.values).toMatchObject(values);
});
