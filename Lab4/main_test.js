const puppeteer = require('puppeteer');

(async () => {
    // Launch the browser with headless mode and no-sandbox args as specified
    const browser = await puppeteer.launch({headless: true, args: ['--no-sandbox']});

    // Open a new blank page
    const page = await browser.newPage();

    // Set a reasonable viewport size
    await page.setViewport({ width: 1080, height: 1024 });

    // 1. Go to https://pptr.dev/
    await page.goto('https://pptr.dev/');

    // 2. Click on the search button to open the search input
    await page.locator('.DocSearch-Button').click();

    // 3. Type "chipi chipi chapa chapa" into the search box
    const searchInputSelector = '.DocSearch-Input';
    await page.locator(searchInputSelector).fill('chipi chipi chapa chapa');

    // 4. Wait for the "Docs" section and click the first result
    // Use XPath to precisely locate the first link under the 'Docs' header
    const firstDocResultXPath = "xpath/ //div[text()='Docs']/following-sibling::ul/li[1]/a";
    await page.locator(firstDocResultXPath).click();

    // 5. Catch fragment ID that appears in the URL (remove the leading '#' and decode URI components)
    const fragmentId = await page.evaluate(() => {
        return decodeURIComponent(location.hash).replace(/^#/, '');
    });

    // 6. Wait for the title element with the captured fragment ID
    const titleselector = `#${fragmentId}`;
    await page.waitForSelector(titleselector, { timeout: 3000 });

    // 7. Extract and clean the title text
    const title = await page.$eval(titleselector, el => el.textContent.trim());
    const cleanTitle = title.replace(/\u200b/g, '');
    console.log(cleanTitle);

    // 8. Close the browser
    await browser.close();
})();