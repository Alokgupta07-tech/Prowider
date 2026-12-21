import Link from "next/link";
import { Header } from "@/components/brand";
import { ArrowRight, FileText, Building2 } from "lucide-react";
export default function Home() {
  return (
    <>
      <Header />
      <main className="home">
        <section className="hero">
          <div>
            <span className="eyebrow">Service enquiries</span>
            <h1>
              One request.
              <br />
              <em>Three providers.</em>
            </h1>
            <p>
              Describe what you need and where. We’ll share your enquiry with
              three providers who offer that service, as soon as they have
              capacity.
            </p>
            <Link className="btn primary" href="/request-service">
              Request a service <ArrowRight />
            </Link>
          </div>
          <div
            className="routing"
            aria-label="One enquiry routes to three providers"
          >
            <svg
              viewBox="0 0 400 300"
              role="img"
              aria-label="Enquiry distribution diagram"
            >
              <g fill="none" stroke="#175cd3" strokeWidth="2">
                <path d="M95 150H305M150 150C215 150 170 50 235 50H305M150 150C215 150 170 250 235 250H305" />
              </g>
              {[50, 150, 250].map((y, i) => (
                <g key={y}>
                  <rect
                    x="265"
                    y={y - 34}
                    width="80"
                    height="68"
                    rx="12"
                    fill="white"
                    stroke="#bfd0ed"
                  />
                  <Building2
                    x={292}
                    y={y - 19}
                    width="26"
                    height="26"
                    color="#175cd3"
                  />
                  <text
                    x="305"
                    y={y + 23}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#344965"
                  >
                    Provider {String.fromCharCode(65 + i)}
                  </text>
                  <circle cx="246" cy={y} r="4" fill="#175cd3" />
                </g>
              ))}
              <rect
                x="55"
                y="110"
                width="80"
                height="80"
                rx="16"
                fill="#175cd3"
              />
              <FileText color="white" x="80" y="124" width="30" height="30" />
              <text
                x="95"
                y="175"
                fill="white"
                fontSize="11"
                textAnchor="middle"
              >
                Enquiry
              </text>
            </svg>
          </div>
        </section>
        <section className="directory">
          <h2>Choose a service</h2>
          <div>
            {[1, 2, 3].map((i) => (
              <Link key={i} href={"/request-service?service=" + i}>
                <small>0{i}</small>Service {i}
                <ArrowRight />
              </Link>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
