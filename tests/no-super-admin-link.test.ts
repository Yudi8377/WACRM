import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function listTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listTsxFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("WACRM Client App — Zero Super Admin Dashboard Links & Buttons", () => {
  it("removes 'Buka Dashboard Super Admin' and href='/super-admin' from Analytics & Audit view", () => {
    const analytics = readRel("src/components/crm/analytics-view.tsx");
    expect(analytics).not.toContain("Buka Dashboard Super Admin");
    expect(analytics).not.toContain('href="/super-admin"');
    expect(analytics).not.toContain("Dashboard Super Admin");
    expect(analytics).toContain("Analitik SWOT AI");
  });

  it("has ZERO client UI components linking to /super-admin or rendering 'Buka Dashboard Super Admin'", () => {
    const files = listTsxFiles(path.join(ROOT, "src/components"));
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (
        content.includes("Buka Dashboard Super Admin") ||
        content.includes('href="/super-admin"') ||
        content.includes("href='/super-admin'")
      ) {
        offenders.push(path.relative(ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("cleans Dashboard Super Admin copy from editions catalog and root layout metadata", () => {
    const editions = readRel("src/lib/editions.ts");
    const layout = readRel("src/app/layout.tsx");
    expect(editions).not.toContain("Dashboard Super Admin");
    expect(layout).not.toContain("Super Admin Command Center");
  });
});
