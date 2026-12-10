import { describe, expect, it } from "vitest";
import { ACCIONES } from "@coliseo/motor";

describe("workspace", () => {
  it("la web puede importar el motor", () => {
    expect(ACCIONES).toHaveLength(3);
  });
});
