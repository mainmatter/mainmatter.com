---
title: "Encore’s Rust SDK: a collaboration with Mainmatter"
authorHandle: marcoow
tags: [rust]
bio: "Marco Otte-Witte"
description: "Encore’s Rust SDK brings infrastructure automation into the Rust development workflow, helping teams spend less time setting up environments and more time building their applications."
tagline: '<p><a href="https://encore.dev/">Encore’s</a> Rust SDK brings infrastructure automation into the Rust development workflow, helping teams spend less time setting up environments and more time building their applications. Ahead of its release, Encore invited Mainmatter to independently review the SDK. We worked with their engineers to evaluate the experience of adopting it and recommend refinements informed by Rust’s conventions and ecosystem.</p>'
autoOg: true
---

## What Encore brings to Rust developers

Encore lets developers declare resources such as databases, Pub/Sub topics, and object storage in application code. Its tooling analyzes those declarations and provides the supporting infrastructure locally. For production, [Encore’s platform](https://encore.dev/docs/understanding-encore) combines the application’s requirements with platform configuration to provision infrastructure in your own AWS or GCP account.

This example from our evaluation declares a PostgreSQL database and queries the latest reading for each device:

```rust
use encore::storage::postgres::{Database, Row};

static DB: Database = Database::new("devices").migrations("./migrations");

async fn latest_readings() -> Result<Vec<Row>, encore::Error> {
    DB.query(
        "SELECT DISTINCT ON (device_id) * FROM readings ORDER BY device_id, sequence DESC",
        &[],
    )
    .await
}
```

Encore discovers the database declaration, takes care of connection pooling, and applies the migrations in `./migrations`. Application code queries the database directly using SQL.

## Working together on the developer experience

We built a demo application with several axum services. One accepts device readings over HTTP and stores them in PostgreSQL, then publishes events for another service to process and record decisions. An archive service saves snapshots of the latest readings to object storage. Redis handles rate limiting and caches recent readings.

We chose this combination to exercise more than isolated SDK calls: HTTP requests, asynchronous message delivery, persistence, and background operations had to work together. We first built it without Encore, using Docker Compose and separate infrastructure clients, so we had a baseline for evaluating adoption.

Introducing Encore moved those integrations to SDK resources while keeping the axum services and application behavior. The separate scheduler service was replaced by a job declaration in the archive service. Encore coordinated the local dependencies, making it straightforward to get the services running together. This let us assess the migration work as well as the resulting workflow.

This example shows how the consuming service subscribes to reading events on the `home.telemetry` topic and registers `consume` as its message handler:

```rust
use encore::pubsub::{OrderedTopic, Subscription};
use std::time::Duration;

static TELEMETRY: OrderedTopic<Envelope> = OrderedTopic::named("home.telemetry");

#[encore::pubsub::register]
static HEATING: Subscription<Envelope> =
    Subscription::new(&TELEMETRY, "heating-rules", consume)
        .ack_deadline(Duration::from_secs(60))
        .max_concurrency(1);
```

The subscription connects messages to `consume`, with a 60-second acknowledgement deadline and one message processed at a time. Our full implementation also configures retries and backoff.

Alongside the implementation, we reviewed API design and ecosystem integration, then discussed the findings and design tradeoffs with Encore’s engineers.

## Applying Mainmatter’s Rust expertise

Bringing a development platform to Rust involves adapting its design to the language’s conventions and ecosystem. Developers expect APIs that make good use of Rust’s type system, communicate failures clearly, and compose predictably with the rest of an application. We evaluated how the SDK met those expectations and recommended changes to make it feel familiar to teams already working in Rust.

Integration with established libraries was an important part of that work. Teams have good reasons for choosing their web frameworks, database libraries, and observability tools. Adopting Encore should leave room for those choices. We recommended ways to simplify those integrations while preserving familiar interfaces and development practices.

In the demo, keeping axum meant our routes and request handlers remained ordinary axum code, while database operations moved to Encore’s native PostgreSQL API. That gave us a practical basis for distinguishing what adoption preserved from what developers needed to adapt.

We also connected Encore’s secret handling to the existing `secrecy` crate through an application-defined type:

```rust
use secrecy::SecretString;

pub struct ProtectedSecret(SecretString);

impl encore::secrets::SecretValue for ProtectedSecret {
    fn from_bytes(bytes: &[u8]) -> Result<Self, encore::Error> {
        let value = std::str::from_utf8(bytes)
            .map_err(|_| encore::Error::internal("secret is not UTF-8"))?;

        Ok(Self(SecretString::from(value)))
    }
}
```

Encore supplies the secret bytes and the trait implementation wraps them in `SecretString`. This lets application code use a familiar library’s secret-storage behavior while using Encore to supply the values.

Encore incorporated feedback from the review into its error handling and observability design, bringing those interfaces closer to established Rust practices. The collaboration also gave their engineers an external assessment of the adoption experience and recommendations for further development, connecting Rust-specific design considerations with the platform’s broader goals.

## A shorter feedback loop for backend teams

When a feature needs a new database or message topic, developers need to test it with those dependencies available. In our demo, compiling the services cannot establish that an accepted reading is stored and processed by the consuming service. Running them together against local infrastructure makes that behavior testable.

This makes Encore’s Rust SDK a strong fit for AI-driven development. Rust’s type system expresses constraints directly in code, giving agents explicit rules to work within and allowing the compiler to catch many mistakes before execution. Encore brings the supporting infrastructure into the same local workflow, so an agent can also run integration tests, inspect failures, and iterate. Engineers still define expected behavior and review the results, but agents can carry more of the implementation and verification work forward independently.

## Conclusion

We see real value in Encore’s approach to streamlining backend development. Working with its engineers gave us the opportunity to help refine that experience for Rust teams, combining their platform expertise with our independent perspective on Rust adoption and API design.

We’re excited to see what Rust teams build with [Encore](https://encore.dev/). If you’re developing a Rust SDK or looking for support with backend architecture, [we’d love to talk](/rust-consulting/).
