(() => {
    "use strict";

    const canvas = document.querySelector("#scene");
    const pull = document.querySelector("#pull");
    const guide = document.querySelector("#pull-guide");
    const floor = document.querySelector("#floor");
    const coverage = document.querySelector("#coverage");
    const resetFloor = document.querySelector("#reset-floor");
    const floorAnnouncement = document.querySelector("#floor-announcement");
    const refill = document.querySelector("#refill");
    const hint = document.querySelector("#hint");
    const announcement = document.querySelector("#announcement");
    const ctx = canvas.getContext("2d");
    const floorCtx = floor.getContext("2d");
    if (!ctx || !floorCtx) {
        hint.textContent = "このブラウザーではゲームを表示できません。";
        hint.classList.remove("visually-hidden");
        return;
    }

    const width = 480;
    const height = 454;
    const capacity = 13000;
    const floorCapacity = capacity * 2.5;
    const step = 230;
    const maxTravel = 260;
    const hangingLengthPerUnit = .16;
    const fullRadius = 79;
    const coreRadius = 28;
    const centerY = 165;
    const backX = 149;
    const frontX = 319;
    const paperWidth = frontX - backX;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let remaining = capacity;
    let gesture = null;
    let storedPaper = 0;
    let hangingLength = 0;
    let floorReached = false;
    let celebration = null;
    let floorWidth = 1;
    let floorHeight = 1;
    let sceneBounds;
    let frame = 0;
    let angle = 0;

    function radius() {
        // The amount of paper is proportional to the cross-sectional area of the roll.
        return Math.sqrt(coreRadius ** 2 + (fullRadius ** 2 - coreRadius ** 2) * remaining / capacity);
    }

    function paperGeometry() {
        const r = radius();
        return {
            x: backX - r * .32,
            y: centerY + r * .32,
            length: 113,
            curl: 6
        };
    }

    function ellipse(x, y, rx, ry, fill, stroke) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
        }
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.stroke();
        }
    }

    function gradient(x1, y1, x2, y2, stops, context = ctx) {
        const fill = context.createLinearGradient(x1, y1, x2, y2);
        for (const [offset, color] of stops) fill.addColorStop(offset, color);
        return fill;
    }

    function drawCylinder(r) {
        const body = gradient(0, centerY - r, 0, centerY + r, remaining ? [
            [0, "#e9e7e4"], [.16, "#fdfcfb"], [.40, "#fffefd"],
            [.68, "#f3f0ed"], [.9, "#d8d3cf"], [1, "#c2bcb8"]
        ] : [
            [0, "#b0a092"], [.24, "#d2c0a9"], [.52, "#b5a290"], [1, "#938277"]
        ]);

        ctx.save();
        ctx.shadowColor = "#30273636";
        ctx.shadowBlur = 34;
        ctx.shadowOffsetX = 8;
        ctx.shadowOffsetY = 19;
        ctx.beginPath();
        ctx.moveTo(backX, centerY - r);
        ctx.lineTo(frontX, centerY - r);
        ctx.ellipse(frontX, centerY, r * .43, r, 0, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(backX, centerY + r);
        ctx.ellipse(backX, centerY, r * .43, r, 0, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
        ctx.fillStyle = body;
        ctx.fill();
        ctx.restore();

        ctx.lineWidth = .65;
        ctx.strokeStyle = remaining ? "#b9b2ae88" : "#918175";
        ctx.stroke();
    }

    function drawFace(r) {
        const face = gradient(frontX - r * .43, centerY - r, frontX + r * .43, centerY + r, [
            [0, "#fcfbf9"], [.5, "#eae6e2"], [1, "#d0cac6"]
        ]);
        ctx.lineWidth = .8;
        if (remaining) {
            ellipse(frontX, centerY, r * .43, r, face, "#c7bfba");
            for (let ring = r - 2.8; ring > coreRadius + 1; ring -= 2.65) {
                ellipse(frontX, centerY, ring * .43, ring, null, "#93857c2c");
            }
            ctx.beginPath();
            ctx.ellipse(frontX, centerY, r * .428, r * .985, 0, angle - .32, angle + .32);
            ctx.strokeStyle = "#fffefd";
            ctx.stroke();
        }

        const cardboard = gradient(frontX - 12, centerY - 26, frontX + 12, centerY + 24, [
            [0, "#bfae9b"], [.6, "#ddcbb5"], [1, "#aa9682"]
        ]);
        ellipse(frontX, centerY, coreRadius * .43, coreRadius, cardboard, "#a29388");
        const opening = gradient(frontX - 9, centerY - 21, frontX + 8, centerY + 20, [
            [0, "#54433a"], [.62, "#7f6b5a"], [1, "#a28d77"]
        ]);
        ellipse(frontX + .5, centerY, 8.9, 22.7, opening, "#ab9885");
    }

    function drawPaper(paper, offset) {
        const { x, y, length, curl } = paper;
        const endX = x + curl;
        const endY = y + length;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + paperWidth, y);
        ctx.bezierCurveTo(x + paperWidth - 3, y + length * .4, endX + paperWidth + 2, endY - 25, endX + paperWidth, endY);
        for (let tooth = paperWidth; tooth >= 0; tooth -= 5) {
            ctx.lineTo(endX + tooth, endY + Math.sin(tooth / paperWidth * Math.PI) * 2 + (tooth % 10 ? 1.5 : 0));
        }
        ctx.bezierCurveTo(endX + 3, endY - 16, x - 4, y + length * .46, x, y);
        ctx.closePath();
        ctx.fillStyle = gradient(x, y, x + paperWidth * .47, endY, [
            [0, "#fcfbf9"], [.23, "#fffefc"], [.67, "#faf8f5"], [1, "#e0dad6"]
        ]);
        ctx.fill();
        ctx.strokeStyle = "#b7aeaa82";
        ctx.lineWidth = .85;
        ctx.stroke();
        ctx.clip();

        ctx.strokeStyle = "#9c8e843d";
        ctx.lineWidth = .9;
        ctx.setLineDash([2, 3]);
        for (let seam = y + offset % 43; seam < endY; seam += 43) {
            ctx.beginPath();
            ctx.moveTo(x - 6, seam);
            ctx.quadraticCurveTo(x + paperWidth * .5, seam + 3, endX + paperWidth + 4, seam);
            ctx.stroke();
        }
        ctx.restore();
    }

    function pileTop(x, progress) {
        const edge = Math.min(1, Math.abs(x / floorWidth - .48) * 2);
        const depth = progress * (1 - .37 * edge ** 1.7 * (1 - progress));
        return floorHeight * (1 - depth);
    }

    function feedGeometry(paper, progress) {
        const scale = Math.max(.01, sceneBounds.width / width);
        const x = sceneBounds.left + (paper.x + paper.curl) * scale;
        const tip = sceneBounds.top + (paper.y + paper.length) * scale;
        const span = paperWidth * scale;
        const surface = pileTop(x + span * .5, progress);
        const bottom = floorReached
            ? Math.min(floorHeight, surface + 16)
            : Math.min(surface, tip + hangingLength * scale);
        return { x, tip, span, surface, bottom, scale };
    }

    function drawFeed({ x, tip, span, bottom, scale }) {
        if ((!hangingLength && !floorReached) || bottom <= tip) return;
        const y = tip - 4 * scale;
        const rise = bottom - y;
        const bend = Math.min(1, rise / 160);
        const leftEdge = x - span * .17 * bend;
        const rightEdge = x + span * (1 - .07 * bend);

        floorCtx.beginPath();
        floorCtx.moveTo(x, y);
        floorCtx.lineTo(x + span, y);
        floorCtx.bezierCurveTo(x + span + 7 * bend, y + rise * .32, rightEdge + 18 * bend, bottom - rise * .23, rightEdge, bottom);
        for (let edge = rightEdge - 5 * scale; edge > leftEdge; edge -= 5 * scale) {
            const tooth = Math.round((rightEdge - edge) / (5 * scale)) % 2;
            floorCtx.lineTo(edge, bottom + tooth * 1.25 * scale);
        }
        floorCtx.lineTo(leftEdge, bottom);
        floorCtx.bezierCurveTo(leftEdge + 14 * bend, bottom - rise * .25, x + 10 * bend, y + rise * .32, x, y);
        floorCtx.closePath();
        floorCtx.fillStyle = gradient(x, y, x + span * .75, bottom, [
            [0, "#efebe6"], [.28, "#faf8f5"], [.73, "#f7f3ef"], [1, "#d5ccc5"]
        ], floorCtx);
        floorCtx.fill();
        floorCtx.strokeStyle = "#b2a69d77";
        floorCtx.lineWidth = .8;
        floorCtx.stroke();

        floorCtx.save();
        floorCtx.clip();
        floorCtx.setLineDash([2, 3]);
        const spacing = Math.max(12, 43 * scale);
        for (let seam = y + (capacity - remaining) * scale % spacing; seam < bottom; seam += spacing) {
            floorCtx.beginPath();
            floorCtx.moveTo(leftEdge - 6, seam);
            floorCtx.quadraticCurveTo(x + span * .5, seam + 6, x + span + 30, seam);
            floorCtx.stroke();
        }
        floorCtx.restore();
    }

    function variation(seed) {
        const number = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
        return number - Math.floor(number);
    }

    function drawFold(x, y, span, depth, seed) {
        const slant = (variation(seed) - .5) * depth * 1.2;
        const crease = x + span * (.35 + variation(seed + 1) * .28);
        floorCtx.beginPath();
        floorCtx.moveTo(x, y + depth * .3);
        floorCtx.quadraticCurveTo(crease, y - depth * .5, x + span * .87, y + slant);
        floorCtx.lineTo(x + span, y + depth * .82 + slant);
        floorCtx.quadraticCurveTo(crease + span * .1, y + depth * .6, x + span * .09, y + depth * 1.12);
        floorCtx.quadraticCurveTo(x + span * .04, y + depth * .9, x, y + depth * .3);
        floorCtx.closePath();
        floorCtx.fillStyle = gradient(x, y, x + span * .4, y + depth, [
            [0, "#fffefa"], [.45, "#f5f1eb"], [.72, "#e9e1da"], [1, "#d9cec5"]
        ], floorCtx);
        floorCtx.fill();
        floorCtx.strokeStyle = "#b3a19765";
        floorCtx.lineWidth = .85;
        floorCtx.stroke();

        floorCtx.beginPath();
        floorCtx.moveTo(x + span * .2, y + depth * .82);
        floorCtx.quadraticCurveTo(crease, y + depth * .29, x + span * .91, y + depth * .67 + slant);
        floorCtx.strokeStyle = "#fffdf9ba";
        floorCtx.lineWidth = 2;
        floorCtx.stroke();

        floorCtx.beginPath();
        floorCtx.moveTo(x + span * .47, y + depth * .13);
        floorCtx.quadraticCurveTo(x + span * .52, y + depth * .42, x + span * .58, y + depth * .61);
        floorCtx.setLineDash([1.5, 3]);
        floorCtx.strokeStyle = "#ab9b9166";
        floorCtx.lineWidth = .85;
        floorCtx.stroke();
        floorCtx.setLineDash([]);
    }

    function drawPile(progress) {
        floorCtx.save();
        floorCtx.beginPath();
        floorCtx.moveTo(0, pileTop(0, progress));
        for (let column = 1; column <= 32; column++) {
            const x = column * floorWidth / 32;
            floorCtx.lineTo(x, pileTop(x, progress));
        }
        floorCtx.lineTo(floorWidth, floorHeight);
        floorCtx.lineTo(0, floorHeight);
        floorCtx.closePath();
        floorCtx.shadowColor = "#4e3b3438";
        floorCtx.shadowBlur = 19;
        floorCtx.shadowOffsetY = -3;
        floorCtx.fillStyle = "#eee8e1";
        floorCtx.fill();
        floorCtx.shadowColor = "transparent";
        floorCtx.clip();

        const columns = Math.max(3, Math.ceil(floorWidth / 155));
        const spacing = floorWidth / columns;
        const rise = Math.max(34, Math.min(72, spacing * .57));
        const rows = Math.ceil(Math.max(0, floorHeight - pileTop(floorWidth * .48, progress)) / rise) + 1;
        for (let row = 0; row < rows; row++) {
            for (let col = -1; col <= columns; col++) {
                const seed = row * 101 + col * 9;
                const x = (col + (row % 2) * .53 + variation(seed) * .31) * spacing;
                const y = floorHeight - (row + .6 + variation(seed + 3) * .57) * rise;
                drawFold(x, y, spacing * (1.18 + variation(seed + 4) * .28), rise * (1.05 + variation(seed + 5) * .23), seed);
            }
        }
        floorCtx.restore();
    }

    const confettiColors = ["#fffcfa", "#fff5e6", "#dfbfd0", "#bcb4d1", "#c9d6cb"];

    function drawConfetti(now) {
        if (celebration === null) return;
        const time = (now - celebration) / 1000;
        if (time >= 3.1 || reducedMotion.matches) {
            celebration = null;
            return;
        }

        floorCtx.globalAlpha = Math.min(1, (3.1 - time) * 1.7);
        for (let i = 0; i < 88; i++) {
            const t = time - variation(i + 82) * .7;
            if (t < 0) continue;
            const x = floorWidth * variation(i + 7) + Math.sin(t * 2.8 + i) * 36;
            const y = (t * (.38 + variation(i + 11) * .44) - .09) * floorHeight;
            floorCtx.save();
            floorCtx.translate(x, y);
            floorCtx.rotate(i + time * (2 + variation(i + 32) * 4));
            floorCtx.fillStyle = confettiColors[i % confettiColors.length];
            floorCtx.fillRect(-4, -2, 6 + variation(i + 43) * 7, 3 + variation(i + 52) * 5);
            floorCtx.restore();
        }
        floorCtx.globalAlpha = 1;
    }

    function renderFloor(feed, progress, now) {
        floorCtx.clearRect(0, 0, floorWidth, floorHeight);
        if (remaining || gesture) drawFeed(feed);
        if (storedPaper) drawPile(progress);
        drawConfetti(now);
    }

    function render(now = performance.now()) {
        ctx.clearRect(0, 0, width, height);
        const r = radius();
        const paper = paperGeometry();
        const progress = storedPaper / floorCapacity;
        const feed = feedGeometry(paper, progress);
        drawCylinder(r);
        if (remaining || gesture) drawPaper(paper, capacity - remaining);
        drawFace(r);
        renderFloor(feed, progress, now);
        if (!gesture) {
            // Keep the native button aligned to the visible paper at any display size.
            pull.style.setProperty("--grip-left", `${(paper.x - 5) / width * 100}%`);
            pull.style.setProperty("--grip-top", `${(paper.y + 12) / height * 100}%`);
            pull.style.setProperty("--grip-width", `${(paperWidth + 17) / width * 100}%`);
            const exposedLength = Math.max(0, (feed.bottom - feed.tip) / feed.scale);
            pull.style.setProperty("--grip-height", `${(paper.length - 4 + exposedLength) / height * 100}%`);
        }

        if (celebration !== null && !frame) {
            frame = requestAnimationFrame(time => {
                frame = 0;
                render(time);
            });
        }
    }

    function sizeCanvases() {
        sceneBounds = canvas.getBoundingClientRect();
        const floorBounds = floor.getBoundingClientRect();
        floorWidth = Math.max(1, floorBounds.width);
        floorHeight = Math.max(1, floorBounds.height);
        const density = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.round(sceneBounds.width * density));
        canvas.height = Math.max(1, Math.round(sceneBounds.height * density));
        floor.width = Math.round(floorWidth * density);
        floor.height = Math.round(floorHeight * density);
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        floorCtx.setTransform(floor.width / floorWidth, 0, 0, floor.height / floorHeight, 0, 0);
        render();
    }

    function spend(distance) {
        const used = Math.min(remaining, distance);
        if (!used) return;
        guide.hidden = true;
        remaining -= used;
        angle += used / radius();
        let deposited = used;
        if (!floorReached) {
            const { surface, tip, scale } = feedGeometry(paperGeometry(), storedPaper / floorCapacity);
            const unitsToFloor = Math.max(0, (surface - tip) / scale - hangingLength) / hangingLengthPerUnit;
            const hangingUnits = Math.min(used, unitsToFloor);
            hangingLength += hangingUnits * hangingLengthPerUnit;
            floorReached = used >= unitsToFloor;
            deposited -= hangingUnits;
        }
        if (!deposited || storedPaper === floorCapacity) return;

        storedPaper = Math.min(floorCapacity, storedPaper + deposited);
        coverage.hidden = false;
        const percentage = `${Math.floor(storedPaper / floorCapacity * 100)}%`;
        if (coverage.textContent !== percentage) coverage.textContent = percentage;
        if (storedPaper === floorCapacity) {
            if (!reducedMotion.matches) celebration = performance.now();
            resetFloor.hidden = false;
            floorAnnouncement.textContent = "画面が紙でいっぱいになりました。";
        }
    }

    function releasePaper(fromKeyboard) {
        if (!remaining) {
            pull.hidden = true;
            refill.hidden = false;
            announcement.textContent = "紙がなくなりました。";
            refill.focus();
        } else if (fromKeyboard) {
            announcement.textContent = `ロールの残り約 ${Math.ceil(remaining / capacity * 10) * 10} パーセント。`;
        }
        render();
    }

    function pullOnce() {
        if (!remaining || gesture) return;
        spend(step);
        releasePaper(true);
    }

    pull.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0 || !remaining || gesture) return;
        const bounds = canvas.getBoundingClientRect();
        gesture = {
            id: event.pointerId,
            startY: event.clientY,
            scale: height / bounds.height,
            furthest: 0,
            startX: event.clientX,
            moved: false
        };
        pull.setPointerCapture(event.pointerId);
        pull.classList.add("is-pulling");
        render();
    });

    function moveGesture(event) {
        if (gesture?.id !== event.pointerId) return;
        const travel = (event.clientY - gesture.startY) * gesture.scale;
        gesture.moved ||= Math.abs(travel) > 5 || Math.abs(event.clientX - gesture.startX) > 5;
        const distance = Math.min(maxTravel, Math.max(0, travel - 5));
        spend(Math.max(0, distance - gesture.furthest) * 1.45);
        gesture.furthest = Math.max(distance, gesture.furthest);
        render();
    }

    function endGesture(event) {
        if (gesture?.id !== event.pointerId) return;
        if (event.type === "pointerup") moveGesture(event);
        const { moved } = gesture;
        gesture = null;
        pull.classList.remove("is-pulling");
        if (!moved && event.type === "pointerup") spend(step);
        releasePaper(false);
    }

    pull.addEventListener("pointermove", moveGesture);
    pull.addEventListener("pointerup", endGesture);
    pull.addEventListener("pointercancel", endGesture);
    pull.addEventListener("lostpointercapture", endGesture);
    pull.addEventListener("click", event => {
        // Pointer taps are handled above. Native button clicks from keyboards and AT have no click count.
        if (event.detail === 0) pullOnce();
    });
    pull.addEventListener("keydown", event => {
        if (event.key !== "ArrowDown") return;
        event.preventDefault();
        pullOnce();
    });

    refill.addEventListener("click", () => {
        remaining = capacity;
        hangingLength = 0;
        floorReached = false;
        angle = 0;
        refill.hidden = true;
        guide.hidden = false;
        pull.hidden = false;
        announcement.textContent = "新しいロールに替えました。";
        pull.focus();
        render();
    });

    resetFloor.addEventListener("click", () => {
        storedPaper = 0;
        celebration = null;
        coverage.textContent = "0%";
        coverage.hidden = true;
        resetFloor.hidden = true;
        floorAnnouncement.textContent = "背景をリセットしました。";
        (remaining ? pull : refill).focus();
        render();
    });

    // Suppress the native refresh gesture on older touch browsers as well.
    let touchOrigin = null;
    document.addEventListener("touchstart", event => {
        const touch = event.touches[0];
        touchOrigin = event.touches.length === 1 && window.scrollY <= 0
            ? { x: touch.clientX, y: touch.clientY }
            : null;
    }, { passive: true });

    document.addEventListener("touchmove", event => {
        if (!touchOrigin || event.touches.length !== 1 || !event.cancelable) return;
        const touch = event.touches[0];
        const down = touch.clientY - touchOrigin.y;
        if (down > Math.abs(touch.clientX - touchOrigin.x)) event.preventDefault();
    }, { passive: false });

    pull.hidden = false;
    guide.hidden = false;
    sizeCanvases();
    new ResizeObserver(sizeCanvases).observe(canvas);
    window.addEventListener("resize", sizeCanvases);
    window.addEventListener("scroll", () => {
        sceneBounds = canvas.getBoundingClientRect();
        render();
    }, { passive: true });
})();
