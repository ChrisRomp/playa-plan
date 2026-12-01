import { expect, test } from '@playwright/test';
import {
  expectStripeDecline,
  fillStripeCheckoutForm,
  submitStripePayment,
} from './stripe';

test('fills and submits the Stripe Checkout form inside its iframe', async ({ page }) => {
  await page.route('https://checkout.stripe.com/**', async (route) => {
    const isFormFrame = route.request().url().endsWith('/checkout-form');
    const html = isFormFrame
      ? `<form>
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
        </form>`
      : '<iframe src="/checkout-form"></iframe>';

    await route.fulfill({ contentType: 'text/html', body: html });
  });
  await page.goto('https://checkout.stripe.com/c/pay/cs_test_session');

  await fillStripeCheckoutForm(page);

  const checkoutForm = page.frameLocator('iframe').locator('body');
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
