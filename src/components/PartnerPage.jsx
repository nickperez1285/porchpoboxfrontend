import React from "react";
import { Link } from "react-router-dom";
import Seo from "./Seo";

const sectionCardStyle = {
  background: "#fff",
  border: "1px solid rgba(16,43,85,0.09)",
  borderRadius: 20,
  padding: "28px",
  boxShadow: "0 10px 24px rgba(16,43,85,0.07)",
  marginBottom: 16,
  color: "#222",
};

const sectionHeadingStyle = {
  marginTop: 0,
  fontSize: 22,
};

const listStyle = {
  margin: 0,
  padding: 0,
  listStyle: "none",
  lineHeight: 1.75,
};

const listItemStyle = {
  display: "flex",
  gap: 12,
  alignItems: "flex-start",
  padding: "12px 0",
  borderBottom: "1px solid #edf1f7",
};

const markerStyle = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 22,
  height: 22,
  borderRadius: "50%",
  background: "#1557d6",
  color: "#fff",
  fontSize: 12,
  fontWeight: 700,
  marginTop: 3,
};

const PartnerPage = () => {
  return (
    <div
      className="partner-page"
      style={{
        minHeight: "calc(100vh - 180px)",
        background:
          "radial-gradient(circle at top, rgba(21,87,214,0.09), transparent 28%), linear-gradient(180deg, #fff 0%, #f7f9fc 100%)",
        padding: "40px 20px",
      }}
    >
      <Seo
        title="Become a Package Receiving Partner"
        description="Become a Porch P.O. Box partner and earn money from space you already have by offering secure package receiving to your local community."
        keywords="become a package receiving partner, earn money with package delivery, package pickup business, stop porch pirates, Porch P.O. Box partner"
        path="/become-a-partner"
      />
      <div style={{ maxWidth: 860, margin: "0 auto" }}>
        <section className="mp-income" aria-labelledby="income-heading">
          <div className="mp-income__eyebrow">Earn Extra Income</div>
          <h1 id="income-heading" className="mp-income__title">
            Partners
          </h1>
          <p className="partner-hero__copy">Turn Your Location Into Extra Income</p>
          <h3 className="partner-hero__subtitle">
            Become a Porch P.O. Box Partner
          </h3>
          <p
            className="partner-hero__copy"
          >
            Have a business, office, or community location people already trust?
            <br />
            Porch P.O. Box partners provide a secure place for local residents
            to receive and pick up their packages — while earning extra income
            for every customer they serve.
          </p>
          <ul className="mp-income__list">
            <li>Get Paid Monthly </li>
            <li>No lockers or special equipment needed</li>
            <li>No remodeling</li>
            <li>No deliveries to make </li>
            <li>Takes just a few minutes a day</li>
          </ul>
          <Link className="mp-btn mp-btn--primary" to="/apply">
            Become a Partner
          </Link>
          <div className="partner-hero__flow" aria-label="How earning works">
            <span>We send packages</span>
            <b aria-hidden="true">→</b>
            <span>You hold them securely</span>
            <b aria-hidden="true">→</b>
            <span>Customers pick up</span>
            <b aria-hidden="true">→</b>
            <strong>You get paid</strong>
          </div>
        </section>

        <details className="mp-earnings partner-disclosure" aria-labelledby="earnings-heading">
          <summary className="partner-disclosure__summary">
            {/* <span className="mp-earnings__label">Earn Extra Income</span> */}
            <h2 id="earnings-heading" className="mp-earnings__title">
              HOW MUCH CAN YOU EARN?
            </h2>
          </summary>
          <div>
            <p className="mp-earnings__sub">
              You earn $20/person/month for every subscriber that uses your
              location. Here's what that could look like for your location each
              month.
            </p>
            <div className="mp-earnings__grid">
              {[
                { count: "10", amount: "$200", highlight: false },
                { count: "25", amount: "$500", highlight: false },
                { count: "50", amount: "$1,000", highlight: true },
                { count: "100", amount: "$2,000", highlight: false },
              ].map((tier) => (
                <div
                  className={`mp-earnings__tier${
                    tier.highlight ? " mp-earnings__tier--highlight" : ""
                  }`}
                  key={tier.count}
                >
                  <div className="mp-earnings__count">{tier.count}</div>
                  <div className="mp-earnings__people">subscribers</div>
                  <div className="mp-earnings__amount">{tier.amount}</div>
                  <div className="mp-earnings__per">/month</div>
                </div>
              ))}
            </div>
            <br />
            <h4>
              The more customers your location serves, the more you can earn.
            </h4>
          </div>
        </details>

        <details
          className="mp-partnership partner-disclosure"
          aria-labelledby="partnership-heading"
        >
          <summary className="partner-disclosure__summary">
            {/* <span className="mp-partnership__label">Simple & Straightforward</span> */}
            <h2 id="partnership-heading" className="mp-partnership__title">
              How it Works
            </h2>
          </summary>
          <div>
            <p className="mp-partnership__sub">
              Getting started as a Porch P.O. Box partner is quick and easy.
            </p>
            <div className="mp-partnership__grid">
              {[
                {
                  num: 1,
                  icon: "✅",
                  title: "Get Approved",
                  text: "Tell us about your location and we'll review your application.",
                },
                {
                  num: 2,
                  icon: "📦",
                  title: "Receive Packages",
                  text: "Customers use your Porch P.O. Box address when ordering packages.",
                },
                {
                  num: 3,
                  icon: "🔒",
                  title: "Store & Release",
                  text: "Securely hold packages until customers come to pick them up.",
                },
                {
                  num: 4,
                  icon: "💰",
                  title: "Get Paid",
                  text: "Earn monthly payments based on the customers you serve.",
                },
              ].map((step) => (
                <div className="mp-partnership__step" key={step.num}>
                  <div className="mp-partnership__step-num">{step.num}</div>
                  <div className="mp-partnership__step-icon" aria-hidden="true">
                    {step.icon}
                  </div>
                  <h3 className="mp-partnership__step-title">{step.title}</h3>
                  <p className="mp-partnership__step-desc">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </details>

        <details style={sectionCardStyle} className="partner-disclosure">
          <summary className="partner-disclosure__summary partner-disclosure__summary--card">
            <h2 id="partners-get-heading" className="mp-partnership__title">
              What Partners Get
            </h2>
          </summary>
          <ul style={listStyle}>
            <li style={listItemStyle}>
              {/* <span style={markerStyle} aria-hidden="true">✓</span> */}
              <span>
                <strong>
                  <span aria-hidden="true">💰</span> Monthly Income
                </strong>{" "}
                Earn recurring income from customers using your location.
              </span>
            </li>
            <li style={listItemStyle}>
              {/* <span style={markerStyle} aria-hidden="true">✓</span> */}
              <span>
                <strong>
                  <span aria-hidden="true">📍</span> Bring More People Through
                  Your Door
                </strong>{" "}
                Become a useful resource for people in your local community.
              </span>
            </li>
            <li style={listItemStyle}>
              {/* <span style={markerStyle} aria-hidden="true">✓</span> */}
              <span>
                <strong>
                  <span aria-hidden="true">📣</span> Free Promotion
                </strong>{" "}
                Get featured on the Porch P.O. Box website and help customers
                find your location.
              </span>
            </li>
            <li style={listItemStyle}>
              {/* <span style={markerStyle} aria-hidden="true">✓</span> */}
              <span>
                <strong>
                  <span aria-hidden="true">🤝</span> Support Your Community
                </strong>{" "}
                Help neighbors receive packages safely and conveniently.
              </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Rewards for referrals</strong> —{" "}
                <Link to="/referrals">refer another business</Link> that becomes
                a partner and earn a full year of free service.
              </span>
            </li>
          </ul>
        </details>

        <details style={sectionCardStyle} className="partner-disclosure">
          <summary className="partner-disclosure__summary partner-disclosure__summary--card">
            <h2 id="what-you-need-heading" className="mp-partnership__title">
              What You Need
            </h2>
          </summary>

          <ul style={listStyle}>
            <li style={listItemStyle}>
              <span style={markerStyle}>•</span>
              <span>A physical business or apartment/community location</span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle}>•</span>
              <span> A secure place to hold packages </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle}>•</span>
              <span>Reliable hours for customer pickup </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle}>•</span>
              <span>Your contact and delivery details</span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle}>•</span>
              <span>
                Agreement to the{" "}
                <Link to="/terms/partner">Partner Terms and Conditions</Link>.
              </span>
            </li>
          </ul>
        </details>
        <details
          style={sectionCardStyle}
          className="partner-disclosure"
          aria-labelledby="responsibilities-heading"
        >
          <summary className="partner-disclosure__summary partner-disclosure__summary--card">
            <h2 id="responsibilities-heading" className="mp-partnership__title">
              Partnership Responsibilities
            </h2>
          </summary>
          <p className="partner-responsibilities__intro">
            <strong>
              Your role is simple: keep packages safe and make them available
              for pickup.
            </strong>
          </p>
          <ul style={listStyle}>
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Check in packages promptly</strong> so customers are
                notified as soon as a delivery arrives.
              </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Store packages securely</strong> in a safe, dry, indoor
                area that is not accessible to the general public.
              </span>
            </li>
            {/* <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">✓</span>
              <span>
                <strong>Hold packages for up to one month</strong> from the date
                of check-in until customers pick them up.
              </span>
            </li> */}
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Respect customer privacy</strong> — never open, inspect,
                photograph, or tamper with packages. They are private property.
              </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Use good judgment</strong> — you may refuse packages
                that appear damaged, leaking, or that you reasonably believe
                contain prohibited or illegal items.
              </span>
            </li>
            <li style={listItemStyle}>
              <span style={markerStyle} aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Stay compliant</strong> — maintain appropriate business
                insurance and follow all applicable laws.
              </span>
            </li>
          </ul>
        </details>

        <section className="mp-faq" aria-labelledby="faq-heading">
          <div className="mp-faq__label">Partner FAQ</div>
          <h2 id="faq-heading" className="mp-faq__title">
            Frequently Asked Questions
          </h2>
          <p className="mp-faq__sub">
            Everything you need to know about becoming a Porch P.O. Box partner.
          </p>
          <div className="mp-faq__grid">
            {[
              {
                q: "How much can I earn?",
                a: "Your earnings depend on the number of active customers assigned to your location.",
              },
              {
                q: "Do I need to deliver packages?",
                a: "No. Packages are delivered to your location; your role is to securely hold them for customer pickup.",
              },
              {
                q: "Do I need special equipment?",
                a: "No. You don't need lockers or special equipment — just a safe, dry, indoor space to hold packages.",
              },
              {
                q: "How much space do I need?",
                a: "Very little. A shelf or small storage area that can hold a few packages is enough to get started.",
              },
              {
                q: "What happens if a package is damaged?",
                a: "If a package arrives visibly damaged or leaking, you may refuse it at delivery. Never open, inspect, or tamper with a customer's package.",
              },
              {
                q: "When do I get paid?",
                a: "Payouts are processed at the end of each month, based on your active subscriber count.",
              },
              {
                q: "Can any business become a partner?",
                a: "Locations are reviewed before approval.",
              },
            ].map((item) => (
              <details className="mp-faq__item" key={item.q}>
                <summary className="mp-faq__q">
                  <span className="mp-faq__q-icon">Q.</span>
                  <span>{item.q}</span>
                </summary>
                <p className="mp-faq__a">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="partner-ready" style={sectionCardStyle}>
          <div className="partner-ready__heading">
            <span>Next step</span>
            <h2 id="ready-heading" className="mp-partnership__title">
              Ready to Become a Partner?
            </h2>
            <p>Applying takes just a few minutes.</p>
          </div>
          <ol className="partner-ready__steps">
            <li>
              <strong>Submit your application</strong> — tell us about your
              business and location.
            </li>
            <li>
              <strong>We review</strong> your application and reach out to you.
            </li>
            <li>
              <strong>Get approved</strong> — once approved, your location goes
              live on our site.
            </li>
            <li>
              <strong>Spread the word</strong>
              <span className="partner-ready__step-copy">
                Reach out to your neighbors and local community to let them
                know you are their official Porch P.O. Box partner.
              </span>
            </li>
            <li>
              <strong>Start receiving packages</strong> — check deliveries in
            </li>
            <li>
              <strong>Get paid</strong> — earn payouts every month.
            </li>
          </ol>

          <div className="partner-ready__action">
            <Link className="partner-ready__button" to="/apply">
              Apply to become a partner →
            </Link>
            {/* <strong>No cost to apply.</strong> */}
          </div>
        </div>

        <div className="partner-contact-card" style={sectionCardStyle}>
          <h3 style={sectionHeadingStyle}>Have questions?</h3>
          <p style={{ lineHeight: 1.75, margin: 0 }}>
            We are happy to walk you through the program. Send us a message
            through our contact
            <a href="https://www.porchpobox.com/contact"> contact </a> form or
            submit a{" "}
            <Link to="/referrals" style={{ color: "#1557d6", fontWeight: 600 }}>
              referral
            </Link>{" "}
            and we will get in touch.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PartnerPage;
