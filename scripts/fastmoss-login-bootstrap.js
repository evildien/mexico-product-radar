(() => {
  window.__fastMossLoginBootstrap = true;

  const exactText = (selector, label) => Array.from(document.querySelectorAll(selector))
      .filter((candidate) => candidate.textContent?.trim() === label)
      .at(-1);

  const clickExactText = (selector, label) => {
    const element = exactText(selector, label);
    element?.click();
    return Boolean(element);
  };

  let stableLoggedInTicks = 0;
  const timer = setInterval(() => {
    if (document.querySelector("input[type='password']")) return;

    const searchVisible = document.querySelector("input.ant-input[role='combobox']");
    const guestVisible = (document.body.innerText || "").includes("\u60a8\u5f53\u524d\u662f\u6e38\u5ba2\u8eab\u4efd");
    const loginEntryVisible = Array.from(document.querySelectorAll("div, span"))
      .some((element) => element.textContent?.trim() === "\u767b\u5f55/\u6ce8\u518c");
    const phoneTab = exactText("[role='tab']", "\u624b\u673a\u53f7\u767b\u5f55/\u6ce8\u518c");
    const passwordLogin = exactText("span", "\u5bc6\u7801\u767b\u5f55");
    const loginButton = exactText("button", "\u767b\u5f55");
    const loginUiVisible = guestVisible || loginEntryVisible || phoneTab || passwordLogin || loginButton;

    if (searchVisible && !loginUiVisible) {
      stableLoggedInTicks += 1;
      if (stableLoggedInTicks >= 8) clearInterval(timer);
      return;
    }
    stableLoggedInTicks = 0;
    clickExactText("button", "\u660e\u767d\u4e86");
    if (!phoneTab && !passwordLogin && loginButton) {
      loginButton.click();
      return;
    }
    if (passwordLogin) {
      passwordLogin.click();
      return;
    }
    if (phoneTab) {
      phoneTab.click();
      return;
    }
    clickExactText("div, span", "\u767b\u5f55/\u6ce8\u518c");
  }, 250);
})();
