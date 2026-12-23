/** Gets a question wrong, checks that the page says something useful, then gets it right. */
export async function answer(step, fail) {
  const feedback = step.locator('[data-feedback]');
  const check = step.locator('[data-check-button]');
  const settled = () => step.locator('[data-onward]').isVisible();
  if (await step.getAttribute('data-choice') !== null) {
    const options = step.locator('[data-choice-option]');
    const wrong = step.locator('[data-correct="false"]').first();
    if (await wrong.count()) {
      await wrong.click();
      await check.click();
      if (await settled()) fail('a wrong option was accepted');
      if (!(await feedback.innerText()).trim()) fail('nothing is said about a wrong option');
      if (await wrong.getAttribute('aria-pressed') === 'true') await wrong.click();
    }
    for (let i = 0; i < await options.count(); i++) {
      const o = options.nth(i);
      if ((await o.getAttribute('data-correct') === 'true') !== (await o.getAttribute('aria-pressed') === 'true')) await o.click();
    }
  } else {
    const right = Number(await step.getAttribute('data-answer'));
    const input = step.locator('[data-input]');
    await input.fill(String(right + Math.max(3, Math.abs(right)) * 1.7));
    await check.click();
    if (await settled()) fail('a wrong number was accepted');
    if (!(await feedback.innerText()).trim()) fail('nothing is said about a wrong number');
    await input.fill(String(right));
  }
  await check.click();
  if (!(await settled())) fail(`the right answer was not accepted (said "${await feedback.innerText()}")`);
}

/** Goes through an open lesson page to its end, touching nothing but the questions. */
export async function finishLesson(page, fail) {
  await page.waitForSelector('[data-step][data-state="open"]');
  const steps = page.locator('[data-step]');
  for (let i = 0; i < await steps.count(); i++) {
    const step = steps.nth(i);
    if (await step.locator('.ask').count()) {
      await answer(step, fail);
      await step.locator('[data-onward]').click();
    } else {
      await step.locator('[data-continue]').click();
    }
  }
  await page.locator('[data-finish]').waitFor();
}
