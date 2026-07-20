(() => {
  window.__fastMossLoginBootstrap = true;
  if (window.__fastMossLoginBootstrapTimer !== undefined) {
    clearInterval(window.__fastMossLoginBootstrapTimer);
  }

  const exactText = (selector, label) => Array.from(document.querySelectorAll(selector))
      .filter((candidate) => candidate.textContent?.trim() === label && candidate.getClientRects().length > 0)
      .at(-1);

  const clickExactText = (selector, label) => {
    const element = exactText(selector, label);
    element?.click();
    return Boolean(element);
  };

  let stableLoggedInTicks = 0;
  let stableLoggedOutTicks = 0;
  let phoneLoginSelected = false;
  let totalTicks = 0;
  let timer;
  const stop = () => {
    if (window.__fastMossLoginBootstrapTimer !== timer) return;
    clearInterval(timer);
    delete window.__fastMossLoginBootstrapTimer;
  };
  timer = setInterval(() => {
    totalTicks += 1;
    if (totalTicks >= 240) {
      stop();
      return;
    }
    const passwordInputs = Array.from(document.querySelectorAll("input[type='password']"));
    if (passwordInputs.length === 0) {
      const passwordInput = document.querySelector("input[type='password']");
      if (passwordInput) passwordInputs.push(passwordInput);
    }
    const passwordVisible = passwordInputs.some((passwordInput) =>
      typeof passwordInput.getClientRects !== "function" || passwordInput.getClientRects().length > 0);
    if (passwordVisible) {
      stableLoggedInTicks = 0;
      stableLoggedOutTicks = 0;
      return;
    }

    const searchVisible = document.querySelector("input.ant-input[role='combobox']");
    const guestVisible = (document.body.innerText || "").includes("\u60a8\u5f53\u524d\u662f\u6e38\u5ba2\u8eab\u4efd");
    const loginEntryVisible = Boolean(exactText("div, span", "\u767b\u5f55/\u6ce8\u518c"));
    const phoneTab = exactText("[role='tab']", "\u624b\u673a\u53f7\u767b\u5f55/\u6ce8\u518c");
    const passwordLogin = exactText("span", "\u5bc6\u7801\u767b\u5f55");
    const loginButton = exactText("button", "\u767b\u5f55");
    const noticeButton = exactText("button, div, span", "\u660e\u767d\u4e86");
    const standaloneLoginEntry = Boolean(loginEntryVisible && !phoneTab && !passwordLogin && !loginButton && !noticeButton);
    stableLoggedOutTicks = standaloneLoginEntry ? stableLoggedOutTicks + 1 : 0;

    if (noticeButton) {
      stableLoggedInTicks = 0;
      noticeButton.click();
      return;
    }
    if (!phoneTab && !passwordLogin && loginButton) {
      stableLoggedInTicks = 0;
      phoneLoginSelected = false;
      loginButton.click();
      return;
    }
    if (phoneTab && !phoneLoginSelected) {
      stableLoggedInTicks = 0;
      phoneLoginSelected = true;
      phoneTab.click();
      return;
    }
    if (phoneLoginSelected && passwordLogin) {
      stableLoggedInTicks = 0;
      passwordLogin.click();
      return;
    }
    if (standaloneLoginEntry) {
      stableLoggedInTicks = 0;
      if (stableLoggedOutTicks < 4) return;
      stableLoggedOutTicks = 0;
      phoneLoginSelected = false;
      clickExactText("div, span", "\u767b\u5f55/\u6ce8\u518c");
      return;
    }
    if (guestVisible || phoneTab || passwordLogin || loginButton) {
      stableLoggedInTicks = 0;
      return;
    }
    if (phoneLoginSelected) {
      stableLoggedInTicks = 0;
      phoneLoginSelected = false;
      return;
    }
    if (searchVisible) {
      stableLoggedInTicks += 1;
      if (stableLoggedInTicks >= 8) stop();
      return;
    }
    stableLoggedInTicks = 0;
  }, 250);
  window.__fastMossLoginBootstrapTimer = timer;
})();
