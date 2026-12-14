import { expect, test } from './fixtures/safe-test';

test('homepage exposes the primary conversion path and trust links', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/FINOP Consultant/i);
    await expect(page.getByRole('heading', { level: 1, name: /AI-assisted FINOP/i })).toBeVisible();

    const scheduleLink = page.getByRole('link', { name: 'Schedule a consultation', exact: true });
    await expect(scheduleLink).toHaveAttribute('target', '_blank');
    await expect(scheduleLink).toHaveAttribute('rel', /noopener/);

    await expect(page.locator('footer a[href="/privacy/"]')).toBeVisible();
    await page.goto('/fractional-finop/');
    await expect(page.getByRole('link', { name: /LinkedIn/i }).last()).toBeVisible();
    await expect(page.getByRole('link', { name: /BrokerCheck/i }).last()).toBeVisible();
    await page.goto('/');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        'https://eiriknordgaard.com/images/finop-social-card-v2.png'
    );
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
});

test('compact navigation retains contact and pricing, with both plans accessible', async ({ page }) => {
    await page.setViewportSize({width:390,height:844});
    await page.goto('/');
    await expect(page.locator('.menu')).toBeHidden();
    await expect(page.locator('nav a[href="#contact"]')).toBeVisible();
    await page.locator('.short-link').click();
    await expect(page.locator('#packages')).toBeInViewport();
    await page.locator('.plan-services summary').last().click();
    await expect(page.locator('.plan-services').last().locator('li')).toHaveCount(9);
    await expect(page.getByText('Annual independent audit preparation',{exact:true})).toBeVisible();
});

test('mobile stack and breakpoints preserve the selected layout', async ({ page }) => {
    await page.setViewportSize({width:390,height:844});
    await page.goto('/#operating-model');
    await expect(page.locator('#operating-model')).toBeInViewport();
    await expect(page.locator('#clients')).toBeHidden();
    await page.setViewportSize({width:1440,height:900});
    await expect(page.locator('#clients')).toBeVisible();
    await expect(page.locator('nav a[href="#packages"]')).toBeVisible();
});

test('theme preference survives a page reload', async ({ page }) => {
    await page.goto('/');

    const toggle = page.locator('nav .theme-switch');
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('contact form succeeds without leaving the page', async ({ page }) => {
    await page.route('**/api/contact-submit', async (route) => {
        const fields = new URLSearchParams(route.request().postData() || '');
        expect(fields.get('message')).toBe('Service requested: Ongoing outsourced FINOP\n\nRegression test submission');
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/#contact');

    await page.locator('#inquiry').getByLabel('Full name').fill('Automated Test');
    await page.locator('#inquiry').getByLabel('Work email').fill('qa@example.com');
    await page.getByLabel('What do you need help with?').selectOption('Ongoing outsourced FINOP');
    await page.getByLabel('How can I help?').fill('Regression test submission');
    await page.getByRole('button', { name: 'Send a confidential message' }).click();

    await expect(page.getByText('Thank you. Your message was received. I’ll follow up personally.')).toBeVisible();
    await expect(page).toHaveURL(/#contact$/);
});

test('editorial guide and custom 404 remain accessible', async ({ page }) => {
    await page.goto('/what-does-a-finop-do/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/FINOP/i);
    await expect(page.getByRole('link', { name: 'Eirik Nordgaard', exact: true })).toBeVisible();

    await page.goto('/404/');
    await expect(page.getByRole('link', { name: 'Return home' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('matched eligibility stays readable in landscape and requires backend acceptance', async ({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:844,height:390});
    let count = 0;
    await page.route('**/api/contact-submit', async r=>{
        const data = new URLSearchParams(r.request().postData() || '');
        expect(data.get('form-name')).toBe('contact-form');
        expect(data.get('message')).toContain('35 or fewer');
        expect(data.get('service_interest')).toBe('Ongoing outsourced FINOP');
        await r.fulfill({json:{ok:++count===2}});
    });
    await page.goto('/#packages');
    await page.locator('.fit-open').click();
    for(let n=0;n<5;n++) await page.locator('.step-choices button').first().click();
    const form=page.locator('#fit-request');
    await expect(form.locator('button')).toBeInViewport({ratio:1});
    await expect(form.locator('.call-option a')).toBeInViewport({ratio:1});
    await form.getByLabel('Full name').fill('Local Test');
    await form.getByLabel('Work email').fill('check@example.invalid');
    await form.locator('button').click();
    await expect(form.getByRole('status')).toContainText('couldn’t confirm');
    await expect(form.getByLabel('Full name')).toHaveValue('Local Test');
    await form.locator('button').click();
    await expect(page.locator('#fit-title')).toContainText('Thank you');
    expect(count).toBe(2);
});

test('legacy links reach the new homepage from a guide', async ({page})=>{
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/fractional-finop/');
    await page.locator('a[href="/#services"]:visible').first().click();
    await expect(page.locator('#packages')).toBeInViewport();
    await expect(page.locator('#inquiry')).toBeAttached();
    await page.goto('/#why');
    await expect(page.locator('#approach')).toBeInViewport();
    await page.goto('/#about');
    await expect(page.locator('#clients')).toBeInViewport();
});

test('folding and unfolding through intermediate widths preserves the reading position', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    for (const selector of ['#operating-model', '#packages', '#approach', '#contact']) {
        const section = page.locator(selector);
        await section.evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        for (const widths of [[520, 690, 750, 800, 900], [800, 735, 600, 390]]) {
            for (const width of widths) {
                await page.setViewportSize({ width, height: width === 390 ? 844 : 810 });
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
            }
            // Wait past the browser's post-resize scroll adjustment.
            await page.waitForTimeout(350);
            expect(Math.abs(await section.evaluate(el => el.getBoundingClientRect().top))).toBeLessThan(8);
        }
    }
});

test('pricing stays in view without starting other reveals during a fold', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(async () => {
        await document.fonts.ready;
        document.querySelector('#packages')!.scrollIntoView({ behavior: 'instant' });
    });
    await page.waitForTimeout(350);
    await page.evaluate(() => {
        const target = document.querySelector('#packages')!;
        const sample = () => {
            if (Math.abs(target.getBoundingClientRect().top) > 12) target.setAttribute('data-test-jump', 'true');
            requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
        document.addEventListener('animationstart', event => {
            if (['firm-rise', 'type-heading', 'firm-focus'].includes(event.animationName)) {
                target.setAttribute('data-test-unrelated', event.animationName);
            }
        });
    });
    for (const width of [735, 850, 720, 900, 600, 390]) {
        await page.setViewportSize({ width, height: 810 });
        await page.waitForTimeout(75);
    }
    await page.waitForTimeout(350);
    expect(await page.locator('#packages').getAttribute('data-test-jump')).toBeNull();
    expect(await page.locator('#packages').getAttribute('data-test-unrelated')).toBeNull();
});
