(() => {
    "use strict";

    const stage = document.querySelector("#stage");
    const pull = document.querySelector("#pull");
    const guide = document.querySelector("#pull-guide");
    const floor = document.querySelector("#floor");
    const coverage = document.querySelector("#coverage");
    const resetFloor = document.querySelector("#reset-floor");
    const floorAnnouncement = document.querySelector("#floor-announcement");
    const refill = document.querySelector("#refill");
    const hint = document.querySelector("#hint");
    const announcement = document.querySelector("#announcement");
    const ctx = floor.getContext("2d");
    if (!ctx) {
        hint.textContent = "このブラウザーではゲームを表示できません。";
        hint.classList.remove("visually-hidden");
        return;
    }

    const width = 480;
    const capacity = 13000;
    const floorCapacity = capacity * 2.5;
    const step = 230;
    const maxTravel = 260;
    const hangingLengthPerUnit = .32;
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
    let stageBounds;
    let frame = 0;
    let angle = 0;

    function radius() {
        // The amount of paper is proportional to the cross-sectional area of the roll.
        return Math.sqrt(coreRadius ** 2 + (fullRadius ** 2 - coreRadius ** 2) * remaining / capacity);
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

    function gradient(x1, y1, x2, y2, stops) {
        const fill = ctx.createLinearGradient(x1, y1, x2, y2);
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

    function pileTop(x, progress) {
        const edge = Math.min(1, Math.abs(x / floorWidth - .48) * 2);
        const depth = progress * (1 - .37 * edge ** 1.7 * (1 - progress));
        return floorHeight * (1 - depth);
    }

    function paperGeometry(r, progress) {
        const scale = Math.max(.01, stageBounds.width / width);
        const x = stageBounds.left + (backX - r * .32) * scale;
        const y = stageBounds.top + (centerY + r * .32) * scale;
        const span = paperWidth * scale;
        const tip = y + 113 * scale;
        const surface = pileTop(x + span * .5, progress);
        const bottom = Math.max(tip, floorReached ? surface : Math.min(surface, tip + hangingLength * scale));
        return { x, y, span, tip, surface, bottom, scale };
    }

    function paperOutline({ x, y, span, tip, surface, bottom, scale }, progress) {
        const flex = Math.min(1, (bottom - tip) / (200 * scale));
        const edgeShift = t => scale * ((3 + 7 * flex) * Math.sin(t * Math.PI) - 16 * flex * t * t);
        const left = x + edgeShift(1);
        const endWidth = span * (1 - .035 * flex);
        const meetsPile = floorReached && surface >= tip;
        const endY = endX => meetsPile ? Math.min(floorHeight, pileTop(endX, progress)) : bottom;
        const rightBottom = endY(left + endWidth);
        const leftBottom = endY(left);
        const rightSide = [];
        const leftSide = [];
        const segments = 20;

        for (let point = 0; point <= segments; point++) {
            const t = point / segments;
            const sideX = x + edgeShift(t);
            rightSide.push([sideX + span * (1 - .035 * flex * t), y + (rightBottom - y) * t]);
            leftSide.push([sideX, y + (leftBottom - y) * t]);
        }

        const end = [];
        const teeth = Math.max(2, Math.round(endWidth / (5 * scale)));
        for (let point = 1; point < teeth; point++) {
            const endX = left + endWidth * (1 - point / teeth);
            const scallop = meetsPile ? 0 : (point % 2) * 1.2 * scale;
            end.push([endX, endY(endX) + scallop]);
        }
        return [...rightSide, ...end, ...leftSide.reverse()];
    }

    function drawPaper({ x, y, span, bottom, scale }, outline) {
        ctx.beginPath();
        ctx.moveTo(...outline[0]);
        for (const point of outline.slice(1)) ctx.lineTo(...point);
        ctx.closePath();
        ctx.fillStyle = gradient(x, y, x + span, y, [
            [0, "#f5f1ec"], [.17, "#fdfbf8"], [.64, "#faf8f5"], [1, "#e9e3df"]
        ]);
        ctx.fill();
        ctx.strokeStyle = "#b7aeaa90";
        ctx.lineWidth = .9 * scale;
        ctx.stroke();

        ctx.save();
        ctx.clip();
        ctx.fillStyle = gradient(0, y, 0, y + 13 * scale, [
            [0, "#bbafa533"], [1, "#bbafa500"]
        ]);
        ctx.fillRect(x, y, span, 13 * scale);
        ctx.setLineDash([2 * scale, 3 * scale]);
        ctx.strokeStyle = "#9c8e844d";
        ctx.lineWidth = .85 * scale;
        const spacing = 43 * scale;
        const offset = (capacity - remaining) * hangingLengthPerUnit * scale % spacing;
        for (let seam = y + offset; seam < bottom; seam += spacing) {
            ctx.beginPath();
            ctx.moveTo(x - 21 * scale, seam);
            ctx.quadraticCurveTo(x + span * .5, seam + 3 * scale, x + span + 5 * scale, seam);
            ctx.stroke();
        }
        ctx.restore();
    }

    function updateGrip(outline) {
        const x = outline.map(point => point[0]);
        const y = outline.map(point => point[1]);
        const left = Math.min(...x);
        const top = Math.min(...y);
        const gripWidth = Math.max(...x) - left;
        const gripHeight = Math.max(...y) - top;
        const polygon = outline.map(([x, y]) => `${(x - left).toFixed(2)}px ${(y - top).toFixed(2)}px`).join(", ");

        pull.style.setProperty("--grip-left", `${left - stageBounds.left}px`);
        pull.style.setProperty("--grip-top", `${top - stageBounds.top}px`);
        pull.style.setProperty("--grip-width", `${gripWidth}px`);
        pull.style.setProperty("--grip-height", `${gripHeight}px`);
        pull.style.setProperty("--grip-clip", `polygon(${polygon})`);
    }

    function variation(seed) {
        const number = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
        return number - Math.floor(number);
    }

    function drawFold(x, y, span, depth, seed) {
        const slant = (variation(seed) - .5) * depth * 1.2;
        const crease = x + span * (.35 + variation(seed + 1) * .28);
        ctx.beginPath();
        ctx.moveTo(x, y + depth * .3);
        ctx.quadraticCurveTo(crease, y - depth * .5, x + span * .87, y + slant);
        ctx.lineTo(x + span, y + depth * .82 + slant);
        ctx.quadraticCurveTo(crease + span * .1, y + depth * .6, x + span * .09, y + depth * 1.12);
        ctx.quadraticCurveTo(x + span * .04, y + depth * .9, x, y + depth * .3);
        ctx.closePath();
        ctx.fillStyle = gradient(x, y, x + span * .4, y + depth, [
            [0, "#fffefa"], [.45, "#f5f1eb"], [.72, "#e9e1da"], [1, "#d9cec5"]
        ]);
        ctx.fill();
        ctx.strokeStyle = "#b3a19765";
        ctx.lineWidth = .85;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x + span * .2, y + depth * .82);
        ctx.quadraticCurveTo(crease, y + depth * .29, x + span * .91, y + depth * .67 + slant);
        ctx.strokeStyle = "#fffdf9ba";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x + span * .47, y + depth * .13);
        ctx.quadraticCurveTo(x + span * .52, y + depth * .42, x + span * .58, y + depth * .61);
        ctx.setLineDash([1.5, 3]);
        ctx.strokeStyle = "#ab9b9166";
        ctx.lineWidth = .85;
        ctx.stroke();
        ctx.setLineDash([]);
    }

    function drawPile(progress) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, pileTop(0, progress));
        for (let column = 1; column <= 32; column++) {
            const x = column * floorWidth / 32;
            ctx.lineTo(x, pileTop(x, progress));
        }
        ctx.lineTo(floorWidth, floorHeight);
        ctx.lineTo(0, floorHeight);
        ctx.closePath();
        ctx.shadowColor = "#4e3b3438";
        ctx.shadowBlur = 19;
        ctx.shadowOffsetY = -3;
        ctx.fillStyle = "#eee8e1";
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.clip();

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
        ctx.restore();
    }

    const confettiColors = ["#fffcfa", "#fff5e6", "#dfbfd0", "#bcb4d1", "#c9d6cb"];

    function drawConfetti(now) {
        if (celebration === null) return;
        const time = (now - celebration) / 1000;
        if (time >= 3.1 || reducedMotion.matches) {
            celebration = null;
            return;
        }

        ctx.globalAlpha = Math.min(1, (3.1 - time) * 1.7);
        for (let i = 0; i < 88; i++) {
            const t = time - variation(i + 82) * .7;
            if (t < 0) continue;
            const x = floorWidth * variation(i + 7) + Math.sin(t * 2.8 + i) * 36;
            const y = (t * (.38 + variation(i + 11) * .44) - .09) * floorHeight;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(i + time * (2 + variation(i + 32) * 4));
            ctx.fillStyle = confettiColors[i % confettiColors.length];
            ctx.fillRect(-4, -2, 6 + variation(i + 43) * 7, 3 + variation(i + 52) * 5);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    function render(now = performance.now()) {
        ctx.clearRect(0, 0, floorWidth, floorHeight);
        const r = radius();
        const progress = storedPaper / floorCapacity;
        const paper = paperGeometry(r, progress);
        if (storedPaper) drawPile(progress);

        ctx.save();
        ctx.translate(stageBounds.left, stageBounds.top);
        ctx.scale(paper.scale, paper.scale);
        drawCylinder(r);
        ctx.restore();

        if (remaining || gesture) {
            const outline = paperOutline(paper, progress);
            drawPaper(paper, outline);
            if (!gesture) updateGrip(outline);
        }

        ctx.save();
        ctx.translate(stageBounds.left, stageBounds.top);
        ctx.scale(paper.scale, paper.scale);
        drawFace(r);
        ctx.restore();
        drawConfetti(now);

        if (celebration !== null && !frame) {
            frame = requestAnimationFrame(time => {
                frame = 0;
                render(time);
            });
        }
    }

    function sizeCanvas() {
        stageBounds = stage.getBoundingClientRect();
        const floorBounds = floor.getBoundingClientRect();
        floorWidth = Math.max(1, floorBounds.width);
        floorHeight = Math.max(1, floorBounds.height);
        const density = Math.min(2, window.devicePixelRatio || 1);
        floor.width = Math.round(floorWidth * density);
        floor.height = Math.round(floorHeight * density);
        ctx.setTransform(floor.width / floorWidth, 0, 0, floor.height / floorHeight, 0, 0);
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
            const { surface, tip, scale } = paperGeometry(radius(), storedPaper / floorCapacity);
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
        const bounds = stage.getBoundingClientRect();
        gesture = {
            id: event.pointerId,
            startY: event.clientY,
            scale: width / bounds.width,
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
    sizeCanvas();
    new ResizeObserver(sizeCanvas).observe(stage);
    window.addEventListener("resize", sizeCanvas);
    window.addEventListener("scroll", () => {
        stageBounds = stage.getBoundingClientRect();
        render();
    }, { passive: true });
})();
