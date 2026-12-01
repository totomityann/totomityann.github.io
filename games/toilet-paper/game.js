(() => {
    "use strict";

    const canvas = document.querySelector("#scene");
    const pull = document.querySelector("#pull");
    const refill = document.querySelector("#refill");
    const hint = document.querySelector("#hint");
    const announcement = document.querySelector("#announcement");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        hint.textContent = "このブラウザーではゲームを表示できません。";
        return;
    }

    const width = 480;
    const height = 454;
    const capacity = 1840;
    const step = 105;
    const fullRadius = 79;
    const coreRadius = 28;
    const centerY = 165;
    const backX = 149;
    const frontX = 319;
    const paperWidth = frontX - backX;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let remaining = capacity;
    let gesture = null;
    let tear = null;
    let frame = 0;
    let angle = 0;

    function radius() {
        // The amount of paper is proportional to the cross-sectional area of the roll.
        return Math.sqrt(coreRadius ** 2 + (fullRadius ** 2 - coreRadius ** 2) * remaining / capacity);
    }

    function paperGeometry(extension) {
        const r = radius();
        return {
            x: backX - r * .32,
            y: centerY + r * .32,
            length: 113 + extension,
            curl: 6 + extension * .12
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

    function drawHand(x, y, reach) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.min(reach, 110) * .0013);
        ctx.shadowColor = "#382f3833";
        ctx.shadowBlur = 9;
        ctx.shadowOffsetY = 4;

        // The curled index finger sits over the edge while the other fingers follow below it.
        ctx.beginPath();
        ctx.moveTo(75, 96);
        ctx.lineTo(59, 74);
        ctx.bezierCurveTo(45, 70, 35, 58, 29, 45);
        ctx.lineTo(15, 27);
        ctx.bezierCurveTo(10, 20, 12, 16, 18, 17);
        ctx.lineTo(31, 25);
        ctx.bezierCurveTo(30, 14, 24, 8, 17, 6);
        ctx.lineTo(2, 4);
        ctx.bezierCurveTo(-9, 3, -8, -6, 1, -8);
        ctx.bezierCurveTo(11, -10, 23, -7, 30, -3);
        ctx.bezierCurveTo(35, 0, 39, 7, 43, 13);
        ctx.bezierCurveTo(48, 8, 54, 14, 57, 21);
        ctx.bezierCurveTo(62, 20, 66, 25, 67, 30);
        ctx.bezierCurveTo(73, 31, 75, 38, 76, 45);
        ctx.lineTo(80, 65);
        ctx.lineTo(97, 82);
        ctx.closePath();
        ctx.fillStyle = gradient(0, -12, 72, 82, [
            [0, "#fffdfb"], [.64, "#eee9e5"], [1, "#d6cfcb"]
        ]);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = "#8b807c";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(32, 26);
        ctx.quadraticCurveTo(38, 30, 43, 41);
        ctx.moveTo(43, 13);
        ctx.lineTo(47, 23);
        ctx.moveTo(57, 21);
        ctx.lineTo(60, 29);
        ctx.moveTo(66, 30);
        ctx.lineTo(68, 36);
        ctx.moveTo(69, 91);
        ctx.lineTo(93, 77);
        ctx.strokeStyle = "#9b908b";
        ctx.stroke();
        ctx.restore();
    }

    function drawTear(now) {
        if (!tear) return;
        const elapsed = (now - tear.start) / 360;
        if (elapsed >= 1) {
            tear = null;
            return;
        }

        ctx.save();
        ctx.globalAlpha = 1 - elapsed;
        ctx.translate(tear.x + elapsed * 16, tear.y + elapsed ** 2 * 64);
        ctx.rotate(elapsed * .18);
        if (tear.length > 3) {
            drawPaper({ x: 0, y: 0, length: tear.length, curl: 8 }, capacity - remaining);
        }

        ctx.strokeStyle = "#938884";
        ctx.lineWidth = 1.25;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-9 - elapsed * 7, -9);
        ctx.lineTo(-17 - elapsed * 9, -14);
        ctx.moveTo(paperWidth + 13 + elapsed * 6, -7);
        ctx.lineTo(paperWidth + 21 + elapsed * 8, -13);
        ctx.stroke();
        ctx.restore();
    }

    function render(now = performance.now()) {
        ctx.clearRect(0, 0, width, height);
        const r = radius();
        const paper = paperGeometry(gesture?.extension ?? 0);
        drawCylinder(r);
        if (remaining || gesture) drawPaper(paper, capacity - remaining);
        drawFace(r);
        drawTear(now);
        if (gesture) {
            drawHand(gesture.grip + paper.curl, paper.y + paper.length, gesture.extension);
        }

        if (!gesture) {
            // Keep the native button aligned to the visible paper at any display size.
            pull.style.setProperty("--grip-left", `${(paper.x - 5) / width * 100}%`);
            pull.style.setProperty("--grip-top", `${(paper.y + 12) / height * 100}%`);
            pull.style.setProperty("--grip-width", `${(paperWidth + 17) / width * 100}%`);
            pull.style.setProperty("--grip-height", `${(paper.length - 4) / height * 100}%`);
        }

        if (tear && !frame) {
            frame = requestAnimationFrame(time => {
                frame = 0;
                render(time);
            });
        }
    }

    function sizeCanvas() {
        const bounds = canvas.getBoundingClientRect();
        const density = window.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.round(bounds.width * density));
        canvas.height = Math.max(1, Math.round(bounds.height * density));
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        render();
    }

    function spend(distance) {
        const used = Math.min(remaining, distance);
        remaining -= used;
        angle += used / radius();
    }

    function releasePaper(extension, fromKeyboard) {
        if (!reducedMotion.matches) {
            const paper = paperGeometry(0);
            tear = {
                x: paper.x + paper.curl,
                y: paper.y + paper.length,
                length: extension,
                start: performance.now()
            };
        }
        if (!remaining) {
            pull.hidden = true;
            refill.hidden = false;
            hint.hidden = true;
            announcement.textContent = "紙がなくなりました。";
            refill.focus();
        } else if (fromKeyboard) {
            announcement.textContent = `残り約 ${Math.ceil(remaining / capacity * 10) * 10} パーセント。`;
        }
        render();
    }

    function pullOnce() {
        if (!remaining || gesture) return;
        spend(step);
        releasePaper(31, true);
    }

    pull.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0 || !remaining || gesture) return;
        const bounds = canvas.getBoundingClientRect();
        const paper = paperGeometry(0);
        tear = null;
        gesture = {
            id: event.pointerId,
            startY: event.clientY,
            scale: height / bounds.height,
            furthest: 0,
            extension: 0,
            grip: Math.max(paper.x + 8, Math.min(paper.x + paperWidth - 12, (event.clientX - bounds.left) * width / bounds.width)),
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
        const distance = Math.max(0, travel - 5);
        spend(Math.max(0, distance - gesture.furthest) * 1.45);
        gesture.furthest = Math.max(distance, gesture.furthest);
        gesture.extension = Math.min(105, distance);
        render();
    }

    function endGesture(event) {
        if (gesture?.id !== event.pointerId) return;
        if (event.type === "pointerup") moveGesture(event);
        let { extension, moved, furthest } = gesture;
        gesture = null;
        pull.classList.remove("is-pulling");
        if (!moved && event.type === "pointerup") {
            spend(step);
            extension = 31;
        }
        if (furthest || extension) {
            releasePaper(extension, false);
        } else {
            render();
        }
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
        angle = 0;
        tear = null;
        refill.hidden = true;
        hint.hidden = false;
        pull.hidden = false;
        announcement.textContent = "新しいロールに替えました。";
        pull.focus();
        render();
    });

    pull.hidden = false;
    sizeCanvas();
    new ResizeObserver(sizeCanvas).observe(canvas);
})();
