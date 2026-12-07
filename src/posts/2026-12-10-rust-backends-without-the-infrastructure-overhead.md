---
title: "Rust backends without the infrastructure overhead"
authorHandle: daxhuiberts
tags: [rust]
bio: "Dax Huiberts"
description: "Building Rust backends shouldn't mean managing infrastructure by hand. We reviewed Encore's new Rust SDK ahead of its release and helped bring its API in line with Rust's conventions."
tagline: "<p>Building a Rust backend usually means managing databases, queues and storage alongside your code. Encore’s new Rust SDK takes that work off your plate. Here’s how it works, and how we helped make it feel native to Rust ahead of its release.</p>"
autoOg: true
---

Even a modest Rust service depends on a database, a message queue, a cache or object storage. Each of those has to be provisioned, configured and kept in sync between local development and production.

Teams end up maintaining Docker Compose files, separate infrastructure clients and cloud configuration alongside their application code. That work takes time away from the product itself.

The cost shows up in testing, too. When a feature needs a new database or message topic, developers need to test it with those dependencies available. Compiling the services cannot establish that an accepted request is stored and processed by a downstream consumer. Only running them together against real infrastructure makes that behavior testable.

[Encore's new Rust SDK](https://encore.dev/rs) addresses this by bringing infrastructure automation into the Rust development workflow, helping teams spend less time setting up environments and more time building their applications. Encore invited Mainmatter to independently review the SDK. We worked with their engineers to evaluate the experience of adopting it and recommend refinements informed by Rust’s conventions, the ecosystem, and our experience from a variety of projects.

## How Encore approaches the problem

Encore lets developers declare resources such as databases, Pub/Sub topics, and object storage in application code. Its tooling analyzes those declarations and provides the supporting infrastructure locally. For production, [Encore’s platform](https://encore.dev/docs/understanding-encore) combines the application’s requirements with platform configuration to provision infrastructure in your own AWS or GCP account.

To assess the SDK, we built [a demo application](https://github.com/mainmatter/encore-thermostat/tree/encorify): the backend for a home thermostat system, where thermostat devices report temperature readings that are stored, evaluated by heating rules and archived. We first built it the classic way, with Docker Compose and separate infrastructure clients, and then moved it to Encore.

This example declares a PostgreSQL database and queries the latest temperature reading for each thermostat:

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

Asynchronous messaging works the same way. This example subscribes to reading events on the `home.telemetry` topic and registers `consume` as its message handler:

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

The subscription connects messages to `consume`, with a 60-second acknowledgement deadline and one message processed at a time. Retries and backoff can be configured as well.

### A good fit for AI-driven development

Because the infrastructure runs locally, the whole feedback loop stays on the developer’s machine. That makes Encore’s Rust SDK a strong fit for AI-driven development. Rust’s type system expresses constraints directly in code, giving agents explicit rules to work within and allowing the compiler to catch many mistakes before execution. Encore brings the supporting infrastructure into the same local workflow, so an agent can also run integration tests, inspect failures, and iterate. Engineers still define expected behavior and review the results, but agents can carry more of the implementation and verification work forward independently.

## Bringing a platform to Rust

Bringing a development platform to Rust involves adapting its design to the language’s conventions and ecosystem. Developers expect APIs that make good use of Rust’s type system, communicate failures clearly, and compose predictably with the rest of an application. That is where Encore brought in Mainmatter: we evaluated how the SDK met those expectations and recommended changes to make it feel familiar to teams already working in Rust.

### Testing adoption with a realistic application

To assess the SDK under realistic conditions, the [demo application](https://github.com/mainmatter/encore-thermostat) combines several axum services. One accepts device readings over HTTP and stores them in PostgreSQL, then publishes events for another service to process and record decisions. An archive service saves snapshots of the latest readings to object storage, and Redis handles rate limiting and caches recent readings. We chose this combination to exercise more than isolated SDK calls: HTTP requests, asynchronous message delivery, persistence, and background operations had to work together.

The Docker Compose version gave us a baseline for evaluating adoption. Introducing Encore moved those integrations to SDK resources while keeping the axum services and application behavior. The separate scheduler service was replaced by a job declaration in the archive service, and Encore coordinated the local dependencies, making it straightforward to get the services running together. This let us assess the migration work as well as the resulting workflow.

Alongside the implementation, we reviewed API design and ecosystem integration, then discussed the findings and design tradeoffs with Encore’s engineers.

### Fitting into the existing ecosystem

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

## What changed in the SDK

Encore incorporated feedback from the review into the SDK’s API, bringing it closer to established Rust practices in three areas:

- **Error handling:** we recommended custom error types instead of a single generic error type for everything, so callers can tell failures apart and handle each one deliberately.
- **Observability:** we recommended `tracing` instead of `log`, so the SDK’s instrumentation fits the structured, span-based observability that async Rust applications typically use.
- **Ecosystem integration:** we recommended Cargo features for integrations with other crates, so teams only pull in the integrations they actually use.

> Mainmatter reviewed our Rust SDK design and brought sharp, practical feedback helping us ensure the API feels truly idiomatic for Rust developers.
>
> André Eriksson, Founder @ Encore</span>

The collaboration also gave Encore’s engineers an external assessment of the adoption experience and recommendations for further development, connecting Rust-specific design considerations with the platform’s broader goals.

## Conclusion

Managing infrastructure shouldn’t be the price of building backends in Rust. Encore’s approach removes much of that overhead. Working with its engineers gave us the opportunity to help refine that experience for Rust teams, combining their platform expertise with our independent perspective on Rust adoption and API design. We’re excited to see what Rust teams build with Encore.

If you’re building Rust backends, [give Encore’s Rust SDK a try](https://encore.dev/rs). And if you’re developing a Rust SDK yourself or looking for support with backend architecture, [we’d love to talk](https://mainmatter.com/rust-consulting/).
