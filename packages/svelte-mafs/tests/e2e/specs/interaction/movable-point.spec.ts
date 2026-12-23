import { test, expect, type Page } from "@playwright/test";

/**
 * MovablePoint interaction: mouse drag + keyboard navigation.
 *
 * Fixture: /examples/fixtures/movablepoint/  (viewBox x=[-5,5] y=[-5,5],
 * 400×400 px, initial x=1 y=2, default step=0.1). The fixture exposes a
 * readout with data-x / data-y attrs so we can assert user-space position
 * without reading SVG attrs (which would couple tests to the internal
 * coord system).
 *
 * Svelte 5 $state updates reach the DOM on the next effect flush, not
 * synchronously after the event that triggered them. We rely on
 * toHaveAttribute's auto-waiting rather than reading attrs immediately.
 */

const FIXTURE = "/examples/fixtures/movablepoint/";
/** The chart shows ten units and keeps its shape, so on a phone there is room to spare above and below it. */
function userToPage(
  svgBox: { x: number; y: number; width: number; height: number },
  userX: number,
  userY: number,
) {
  const unit = Math.min(svgBox.width, svgBox.height) / 10;
  return {
    pageX: svgBox.x + svgBox.width / 2 + userX * unit,
    pageY: svgBox.y + svgBox.height / 2 - userY * unit,
  };
}

async function readoutXY(page: Page): Promise<{ x: number; y: number }> {
  const r = page.getByTestId("movable-point-readout");
  const x = Number(await r.getAttribute("data-x"));
  const y = Number(await r.getAttribute("data-y"));
  return { x, y };
}

test.describe("MovablePoint interaction", () => {
  test("follows the mouse, also when it leaves the chart, until it is let go", async ({ page }) => {
    await page.goto(FIXTURE);
    await page.waitForFunction(() => "__fixtureHydrated" in window);
    const box = (await page.locator("[data-mafs-root]").boundingBox())!;
    const at = (x: number, y: number) => {
      const { pageX, pageY } = userToPage(box, x, y);
      return [pageX, pageY] as const;
    };
    const readout = page.getByTestId("movable-point-readout");

    await page.mouse.move(...at(1, 2));
    await page.mouse.down();
    await page.mouse.move(...at(-2, -1), { steps: 10 });
    await expect.poll(async () => (await readoutXY(page)).x).toBeCloseTo(-2, 1);
    expect((await readoutXY(page)).y).toBeCloseTo(-1, 1);

    // Below the chart, where there is nothing to hear it.
    await page.mouse.move(...at(-3, -7), { steps: 5 });
    await expect.poll(async () => (await readoutXY(page)).x).toBeCloseTo(-3, 1);
    await page.mouse.up();
    const left = await readout.getAttribute("data-x");
    await page.mouse.move(...at(4, 4), { steps: 5 });
    await page.waitForTimeout(100);
    await expect(readout).toHaveAttribute("data-x", left!);
  });

  test("a press between two of them belongs to the nearest one", async ({ page }) => {
    await page.goto(`${FIXTURE}?two`);
    await expect(page.locator(".mafs-movable-point")).toHaveCount(2);
    const box = (await page.locator("[data-mafs-root]").boundingBox())!;
    const drag = async (from: number, to: number) => {
      const { pageX, pageY } = userToPage(box, from, 2);
      await page.mouse.move(pageX, pageY);
      await page.mouse.down();
      await page.mouse.move(userToPage(box, to, 2).pageX, pageY, { steps: 5 });
      await page.mouse.up();
    };
    const readout = page.getByTestId("movable-point-readout");
    const otherX = async () => Number(await readout.getAttribute("data-other-x"));

    await drag(1.1, -1.9);
    await expect.poll(async () => (await readoutXY(page)).x).toBeCloseTo(-2, 1);
    expect(await otherX()).toBe(1.5);
    await drag(1.5, 3.5);
    await expect.poll(otherX).toBeCloseTo(3.5, 1);
    expect((await readoutXY(page)).x).toBeCloseTo(-2, 1);
  });

  test("a tap picks it up, and the next tap on the chart puts it down", async ({ page }) => {
    await page.goto(FIXTURE);
    await page.waitForFunction(() => "__fixtureHydrated" in window);
    const box = (await page.locator("[data-mafs-root]").boundingBox())!;
    const press = (x: number, y: number) => {
      const { pageX, pageY } = userToPage(box, x, y);
      return page.mouse.click(pageX, pageY);
    };
    const isAt = async (x: number, y: number) => {
      await page.waitForTimeout(100);
      const now = await readoutXY(page);
      expect(now.x).toBeCloseTo(x, 1);
      expect(now.y).toBeCloseTo(y, 1);
    };

    await press(-3, -3);
    await isAt(1, 2);
    await press(1, 2);
    await isAt(1, 2);
    await press(3, -2);
    await isAt(3, -2);
    // It was put down, so the next one does nothing.
    await press(0, 0);
    await isAt(3, -2);

    // A second tap on the point, or Escape, lets go of it.
    await press(3, -2);
    await press(3, -2);
    await press(0, 0);
    await isAt(3, -2);
    await press(3, -2);
    await page.keyboard.press("Escape");
    await press(0, 0);
    await isAt(3, -2);

    // Dragging it doesn't pick it up.
    const { pageX, pageY } = userToPage(box, 3, -2);
    await page.mouse.move(pageX, pageY);
    await page.mouse.down();
    await page.mouse.move(pageX - 60, pageY, { steps: 5 });
    await page.mouse.up();
    const { x } = await readoutXY(page);
    await press(-4, 4);
    await isAt(x, -2);
  });

  test("arrow keys nudge by step (0.1)", async ({ page }) => {
    await page.goto(FIXTURE);
    // Wait for Svelte $effect to run, proving `use:drag` is attached and
    // onkeydown is active. Otherwise early interactions silently no-op.
    await page.waitForFunction(() => "__fixtureHydrated" in window);
    const slider = page.getByRole("slider");
    await slider.focus();
    const readout = page.getByTestId("movable-point-readout");

    // Initial: x=1, y=2. After ArrowRight + ArrowUp: x=1.1, y=2.1.
    // JS: 1 + 0.1 === 1.1 exactly, 2 + 0.1 === 2.1 exactly, so stringified
    // attributes land as "1.1" / "2.1" with no FP rounding artefact.
    await slider.press("ArrowRight");
    await expect(readout).toHaveAttribute("data-x", "1.1");

    await slider.press("ArrowUp");
    await expect(readout).toHaveAttribute("data-y", "2.1");
  });

  test("Shift+arrow nudges by 10× step", async ({ page }) => {
    await page.goto(FIXTURE);
    // Wait for Svelte $effect to run, proving `use:drag` is attached and
    // onkeydown is active. Otherwise early interactions silently no-op.
    await page.waitForFunction(() => "__fixtureHydrated" in window);
    const slider = page.getByRole("slider");
    await slider.focus();
    const readout = page.getByTestId("movable-point-readout");

    // Initial: x=1, y=2. Shift+ArrowLeft: x = 1 + (−0.1 × 10) = 0 exactly.
    // Shift+ArrowDown: y = 2 + (−0.1 × 10) = 1 exactly.
    await slider.press("Shift+ArrowLeft");
    await expect(readout).toHaveAttribute("data-x", "0");

    await slider.press("Shift+ArrowDown");
    await expect(readout).toHaveAttribute("data-y", "1");
  });
});
