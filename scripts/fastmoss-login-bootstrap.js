(() => {
  window.__fastMossLoginBootstrap = true;

  const clickExactText = (label) => {
    const element = Array.from(document.querySelectorAll("button, [role='tab'], [onclick], div, span"))
      .filter((candidate) => candidate.textContent?.trim() === label)
      .at(-1);
    element?.click();
    return Boolean(element);
  };

  const timer = setInterval(() => {
    const searchVisible = document.querySelector("input.ant-input[role='combobox']");
    const loginEntryVisible = Array.from(document.querySelectorAll("div, span"))
      .some((element) => element.textContent?.trim() === "\u767b\u5f55/\u6ce8\u518c");
    if (searchVisible && !loginEntryVisible) {
      clearInterval(timer);
      return;
    }
    if (document.querySelector("input[type='password']")) return;
    clickExactText("\u660e\u767d\u4e86");
    const phoneTab = Array.from(document.querySelectorAll("[role='tab']"))
      .find((element) => element.textContent?.trim() === "\u624b\u673a\u53f7\u767b\u5f55/\u6ce8\u518c");
    if (!phoneTab && !clickExactText("\u767b\u5f55/\u6ce8\u518c")) clickExactText("\u767b\u5f55");
    else if (!clickExactText("\u5bc6\u7801\u767b\u5f55")) phoneTab?.click();
  }, 250);
})();
