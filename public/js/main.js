/* =========================================================
   SCHOOL WEBSITE - MAIN JAVASCRIPT
========================================================= */


/* =========================================================
   1. MOBILE NAVIGATION
========================================================= */

const menuButton = document.querySelector(".mobile-menu-button");
const navigation = document.querySelector(".main-navigation");

if (menuButton && navigation) {

    menuButton.addEventListener("click", () => {

        navigation.classList.toggle("mobile-navigation-active");

        const isOpen =
            navigation.classList.contains(
                "mobile-navigation-active"
            );

        menuButton.setAttribute(
            "aria-expanded",
            isOpen
        );

    });

}


/* =========================================================
   2. CLOSE MOBILE NAVIGATION WHEN LINK IS CLICKED
========================================================= */

const navigationLinks =
    document.querySelectorAll(
        ".main-navigation a"
    );

navigationLinks.forEach(link => {

    link.addEventListener("click", () => {

        if (
            navigation &&
            navigation.classList.contains(
                "mobile-navigation-active"
            )
        ) {

            navigation.classList.remove(
                "mobile-navigation-active"
            );

            if (menuButton) {

                menuButton.setAttribute(
                    "aria-expanded",
                    "false"
                );

            }

        }

    });

});


/* =========================================================
   3. CURRENT YEAR
========================================================= */

const currentYear =
    document.querySelector("#current-year");

if (currentYear) {

    currentYear.textContent =
        new Date().getFullYear();

}


/* =========================================================
   4. NEWSLETTER FORM
========================================================= */

const newsletterForm =
    document.querySelector(".newsletter-form");

if (newsletterForm) {

    newsletterForm.addEventListener(
        "submit",
        function (event) {

            event.preventDefault();

            const emailInput =
                newsletterForm.querySelector(
                    'input[type="email"]'
                );

            if (!emailInput) return;

            const email =
                emailInput.value.trim();

            if (email === "") {

                alert(
                    "Please enter your email address."
                );

                return;
            }

            alert(
                "Thank you for subscribing to our newsletter!"
            );

            newsletterForm.reset();

        }
    );

}


/* =========================================================
   5. SCROLL REVEAL ANIMATION
========================================================= */

const animatedElements =
    document.querySelectorAll(
        ".about-card, " +
        ".programme-card, " +
        ".subject-card, " +
        ".teacher-card, " +
        ".news-card, " +
        ".event-item, " +
        ".testimonial-card"
    );


const revealObserver =
    new IntersectionObserver(
        (entries) => {

            entries.forEach(entry => {

                if (entry.isIntersecting) {

                    entry.target.classList.add(
                        "element-visible"
                    );

                    revealObserver.unobserve(
                        entry.target
                    );

                }

            });

        },
        {
            threshold: 0.15
        }
    );


animatedElements.forEach(element => {

    element.classList.add(
        "element-hidden"
    );

    revealObserver.observe(element);

});


/* =========================================================
   6. ACTIVE NAVIGATION
========================================================= */

const sections =
    document.querySelectorAll(
        "main section[id]"
    );

const navItems =
    document.querySelectorAll(
        ".main-navigation a"
    );


const sectionObserver =
    new IntersectionObserver(
        (entries) => {

            entries.forEach(entry => {

                if (entry.isIntersecting) {

                    const currentSection =
                        entry.target.getAttribute(
                            "id"
                        );

                    navItems.forEach(link => {

                        link.classList.remove(
                            "active"
                        );

                        const linkTarget =
                            link.getAttribute(
                                "href"
                            );

                        if (
                            linkTarget ===
                            `#${currentSection}`
                        ) {

                            link.classList.add(
                                "active"
                            );

                        }

                    });

                }

            });

        },
        {
            threshold: 0.35
        }
    );


sections.forEach(section => {

    sectionObserver.observe(section);

});