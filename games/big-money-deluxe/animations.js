(function () {
    "use strict";

    const activeCounters = new WeakMap();
    let activeCelebration = null;
    let celebrationTimer = 0;

    function prefersReducedMotion() {
        return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    }

    function countValue(element, from, to, format, duration = 520) {
        if (!element) return;

        const activeCounter = activeCounters.get(element);
        const startValue = activeCounter?.value ?? from;
        activeCounter?.cancel();
        if (prefersReducedMotion() || !Number.isFinite(startValue) || !Number.isFinite(to) || startValue === to) {
            element.textContent = format(to);
            element.classList.remove("is-counting");
            activeCounters.delete(element);
            return;
        }

        const startTime = performance.now();
        let frameId = 0;
        const counter = {
            value: startValue,
            cancel() {
                cancelAnimationFrame(frameId);
            },
        };
        activeCounters.set(element, counter);
        element.classList.add("is-counting");

        const tick = (now) => {
            const progress = Math.min(1, (now - startTime) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            counter.value = startValue + (to - startValue) * eased;
            element.textContent = format(counter.value);
            if (progress < 1) {
                frameId = requestAnimationFrame(tick);
                return;
            }
            element.textContent = format(to);
            element.classList.remove("is-counting");
            activeCounters.delete(element);
        };

        frameId = requestAnimationFrame(tick);
    }

    function celebrate(target, level) {
        if (!target) return;

        activeCelebration?.remove();
        clearTimeout(celebrationTimer);
        activeCelebration = null;
        if (prefersReducedMotion() || !["medium", "big", "jackpot"].includes(level)) return;

        const bounds = target.getBoundingClientRect();
        const layer = document.createElement("div");
        layer.className = `big-money-celebration big-money-celebration--${level}`;
        layer.setAttribute("aria-hidden", "true");

        const coinCount = level === "jackpot" ? 30 : level === "big" ? 20 : 12;
        for (let index = 0; index < coinCount; index++) {
            const coin = document.createElement("span");
            const isSparkle = level === "jackpot" && index % 5 === 0;
            coin.className = isSparkle ? "celebration-sparkle" : "celebration-coin";
            coin.textContent = isSparkle ? "✦" : "$";
            coin.style.left = `${bounds.left + Math.random() * bounds.width}px`;
            coin.style.top = `${Math.max(0, bounds.top - 10 + Math.random() * 28)}px`;
            coin.style.setProperty("--coin-drift", `${Math.round((Math.random() - 0.5) * 150)}px`);
            coin.style.setProperty("--coin-fall", `${Math.round(Math.min(window.innerHeight * 0.6, bounds.height + 180))}px`);
            coin.style.setProperty("--coin-spin", `${Math.round((Math.random() - 0.5) * 900)}deg`);
            coin.style.setProperty("--coin-delay", `${Math.round(Math.random() * 220)}ms`);
            layer.appendChild(coin);
        }

        document.body.appendChild(layer);
        activeCelebration = layer;
        celebrationTimer = window.setTimeout(() => {
            layer.remove();
            if (activeCelebration === layer) activeCelebration = null;
        }, 2200);
    }

    window.bigMoneyMotion = { countValue, celebrate };
})();
