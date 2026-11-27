"use strict";

const menu = document.getElementById("site-menu");
const menuToggle = document.getElementById("menu-toggle");
const menuClose = document.getElementById("menu-close");
const menuBackdrop = menu.querySelector(".site-menu-backdrop");
let previousBodyPaddingRight = "";
let scrollbarCompensation = 0;

function compensaScrollbar() {
    const gutter = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    if (gutter === 0) return;
    previousBodyPaddingRight = document.body.style.paddingRight;
    scrollbarCompensation = gutter;
    document.body.style.paddingRight = `${gutter}px`;
}

function ripristinaScrollbar() {
    if (!scrollbarCompensation) return;
    document.body.style.paddingRight = previousBodyPaddingRight;
    previousBodyPaddingRight = "";
    scrollbarCompensation = 0;
}

function openMenu() {
    if (menu.classList.contains("open")) return;
    compensaScrollbar();
    menu.inert = false;
    menu.setAttribute("aria-hidden", "false");
    menuToggle.setAttribute("aria-expanded", "true");
    menu.classList.add("open");
    document.body.classList.add("menu-open");
    menuClose.focus({ preventScroll: true });
}

function closeMenu() {
    menu.classList.remove("open");
    menu.setAttribute("aria-hidden", "true");
    menu.inert = true;
    menuToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
    ripristinaScrollbar();
    menuToggle.focus({ preventScroll: true });
}

menuToggle.addEventListener("click", openMenu);
menuClose.addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
menu.addEventListener("click", (event) => {
    if (event.target.closest(".site-menu-links a")) closeMenu();
});
document.addEventListener("keydown", (event) => {
    if (!menu.classList.contains("open")) return;
    if (event.key === "Escape") {
        closeMenu();
    } else if (event.key === "Tab") {
        const focusable = [...menu.querySelectorAll("button, a[href]")];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
});
