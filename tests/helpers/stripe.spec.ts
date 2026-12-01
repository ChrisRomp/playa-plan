import { expect, Page, test } from '@playwright/test';
import {
  expectStripeDecline,
  fillStripeCheckoutForm,
  submitStripePayment,
} from './stripe';

const checkoutFormMarkup = `<form>
  <label>Email <input aria-label="Email"></label>
  <label>Card number <input aria-label="Card number"></label>
  <label>Expiration <input aria-label="Expiration (MM/YY)"></label>
  <label>Security code <input aria-label="Security code"></label>
  <label>Name on card <input aria-label="Name on card"></label>
  <label>ZIP code <input aria-label="ZIP code"></label>
  <button type="button" id="pay">Pay</button>
  <div role="alert" style="display: none">Your card was declined.</div>
  <script>
    document.querySelector('#pay').addEventListener('click', () => {
      document.querySelector('[role="alert"]').style.display = 'block';
    });
  </script>
</form>`;

async function mockStripeCheckout(page: Page, checkoutPageMarkup: string): Promise<void> {
  await page.route('https://checkout.stripe.com/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const html =
      path === '/checkout-form'
        ? checkoutFormMarkup
        : path === '/unrelated'
          ? '<p>Unrelated iframe</p>'
          : checkoutPageMarkup;

    await route.fulfill({ contentType: 'text/html', body: html });
  });
  await page.goto('https://checkout.stripe.com/c/pay/cs_test_session');
}

test('fills and submits the Stripe Checkout form inside its iframe', async ({ page }) => {
  await mockStripeCheckout(
    page,
    '<iframe src="/unrelated"></iframe><iframe src="/checkout-form"></iframe>'
  );

  await fillStripeCheckoutForm(page);

  const checkoutForm = page.frameLocator('iframe').nth(1).locator('body');
  await expect(checkoutForm.getByRole('textbox', { name: 'Email' })).toHaveValue(
    'stripe-receipt@test.playaplan.local'
  );
  await expect(checkoutForm.getByRole('textbox', { name: 'Card number' })).toHaveValue(
    '4242424242424242'
  );
  await expect(checkoutForm.getByRole('textbox', { name: /^Expiration/i })).toHaveValue('12 / 34');
  await expect(checkoutForm.getByRole('textbox', { name: 'Security code' })).toHaveValue('123');
  await expect(checkoutForm.getByRole('textbox', { name: 'Name on card' })).toHaveValue('Test User');
  await expect(checkoutForm.getByRole('textbox', { name: 'ZIP code' })).toHaveValue('94110');

  await submitStripePayment(page);
  await expectStripeDecline(page);
});

test('uses the top-level checkout form when an unrelated iframe is present', async ({ page }) => {
  await mockStripeCheckout(page, `<iframe src="/unrelated"></iframe>${checkoutFormMarkup}`);

  await fillStripeCheckoutForm(page);

  await expect(page.getByRole('textbox', { name: 'Card number' })).toHaveValue('4242424242424242');
});

test('waits for the checkout iframe when it attaches after an unrelated iframe', async ({
  page,
}) => {
  await mockStripeCheckout(
    page,
    `<iframe src="/unrelated"></iframe>
    <script>
      window.setTimeout(() => {
        const checkoutFrame = document.createElement('iframe');
        checkoutFrame.src = '/checkout-form';
        document.body.append(checkoutFrame);
      }, 250);
    </script>`
  );

  await fillStripeCheckoutForm(page);

  const checkoutForm = page.frameLocator('iframe').nth(1).locator('body');
  await expect(checkoutForm.getByRole('textbox', { name: 'Card number' })).toHaveValue(
    '4242424242424242'
  );
});
