import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';

async function runTest() {
  console.log('🚀 Testing "Delegate to Elves" one-click end-to-end auto-run...\n');
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  // Listen for console messages
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`   [error] ${msg.text()}`);
    }
  });
  page.on('pageerror', error => console.log(`   [page error] ${error.message}`));

  try {
    console.log('1️⃣ Loading page...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    console.log('   ✅ Page loaded');

    console.log('2️⃣ Clicking "🎅 Delegate to Elves" button...');
    const delegateBtn = page.locator('button:has-text("Delegate to Elves")');
    await delegateBtn.waitFor({ state: 'visible', timeout: 5000 });
    await delegateBtn.click();
    console.log('   ✅ Delegate button clicked');

    console.log('3️⃣ Waiting for auto-run to start...');
    await page.waitForSelector('text=Head Elf (Jimmy) orchestrating', { timeout: 5000 });
    console.log('   ✅ Auto-run started');

    console.log('4️⃣ Waiting for complete auto-run (this takes ~15 seconds)...');
    
    // Wait for the stage to show "Complete!" or for the Workshop to be OPEN
    // This is the most reliable indicator that the auto-run finished
    let complete = false;
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(1000);
      
      const headerText = await page.locator('header').textContent();
      const workshopOpen = headerText?.includes('OPEN');
      const stageComplete = headerText?.includes('Complete!');
      const delegateVisible = await page.locator('button:has-text("Delegate to Elves")').isVisible();
      
      console.log(`   ${i+1}s: ${workshopOpen ? 'OPEN' : 'FROZEN'} | Stage: ${stageComplete ? 'Complete' : (delegateVisible ? 'idle' : 'running')}`);
      
      if (workshopOpen || (delegateVisible && i > 10)) {
        complete = true;
        break;
      }
    }

    if (!complete) {
      throw new Error('Auto-run did not complete within 40 seconds');
    }

    console.log('   ✅ Auto-run completed');
    
    // Wait a bit more for the final animations and modal to appear
    await page.waitForTimeout(2000);

    console.log('5️⃣ Verifying final state...');
    
    // Check Workshop OPEN (using header to avoid ambiguity)
    const workshopOpenHeader = await page.locator('header').textContent();
    const workshopOpen = workshopOpenHeader?.includes('OPEN') || false;
    console.log(`   ${workshopOpen ? '✅' : '❌'} Workshop OPEN: ${workshopOpen}`);

    // Check recovered amount ($4,650)
    const headerText = await page.locator('header').textContent();
    const hasRecovered = headerText?.includes('$4,650') || headerText?.includes('$4650');
    console.log(`   ${hasRecovered ? '✅' : '❌'} $4,650 recovered: ${hasRecovered}`);

    // Check Audit Results modal and ALL PASS using page content
    const pageText = await page.locator('body').textContent();
    const auditResults = pageText?.includes('Audit Elf Verification') || false;
    console.log(`   ${auditResults ? '✅' : '❌'} Audit Results modal: ${auditResults}`);

    const allPass = pageText?.includes('ALL PASS') || false;
    console.log(`   ${allPass ? '✅' : '❌'} ALL PASS: ${allPass}`);

    // Check 403 enforcement was shown (should be cleared by now, but let's verify the flow worked)
    const gateApproved = headerText?.includes('APPROVED');
    console.log(`   ${gateApproved ? '✅' : '❌'} Gate APPROVED: ${gateApproved}`);

    // Dismiss the modal by clicking anywhere
    try {
      await page.click('body', { position: { x: 10, y: 10 }, timeout: 1000 });
      await page.waitForTimeout(500);
    } catch {}

    // Check call transcripts - the transcripts should be in page content after modal dismissed
    const bodyAfterDismiss = await page.locator('body').textContent();
    const hasBillingDesk = bodyAfterDismiss?.includes('Billing Desk') || bodyAfterDismiss?.includes('billing_desk') || false;
    console.log(`   ${hasBillingDesk ? '✅' : '❌'} Call transcripts: ${hasBillingDesk}`);

    const allPassed = workshopOpen && hasRecovered && auditResults && allPass && gateApproved;

    console.log('\n' + '='.repeat(50));
    console.log('📊 DELEGATE TO ELVES TEST RESULTS');
    console.log('='.repeat(50));
    if (allPassed) {
      console.log('✅ One-click "Delegate to Elves" runs complete workflow');
      console.log('✅ All stages execute with proper pacing');
      console.log('✅ Workshop reopens at $4,650 / $4,500');
      console.log('✅ Audit Elf ALL PASS verification shown');
      console.log('✅ Gate approved after Santa approval');
    } else {
      console.log('❌ Some checks failed - see details above');
    }
    console.log('='.repeat(50) + '\n');

    if (!allPassed) {
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.message);
    
    // Take screenshot on failure
    await page.screenshot({ path: '/tmp/delegate-test-failure.png' });
    console.log('Screenshot saved to /tmp/delegate-test-failure.png');
    
    process.exit(1);
  } finally {
    await browser.close();
  }
}

runTest().catch(console.error);
