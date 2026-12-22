---
title: Migrating C to Rust
level: Advanced
catalogTopic: Migration and interoperability
cardSummary: "Migrate real C code to Rust using FFI, safe abstractions, and tests."
tags: rust
technology: rust
format: 3 days
subtext: Bookable for teams – on-site or remote
ticket_tailor_event_series_id: es_2299344
description: >-
  This 3-day workshop gives C/C++ developers a clear, practical path to migrating real C code to Rust, covering FFI boundaries, safe abstractions, and testing.


introduction: >
  <p>Migrating C code to Rust is rarely a single “rewrite” step. It’s a process that forces you to weave together these two very different systems. Calling conventions, memory management, 
    tooling, and (most importantly) how you structure and test your code. These things can quickly explode in complexity if 
    misunderstood or incorrectly managed.</p>
  <p>We designed this workshop to give your team a coherent path from “I can write Rust” to “I can ship Rust in a C codebase” 
    without hand-waving over these complexities.</p>
  <p>We start from the fundamentals of C/Rust interoperability and gradually build up to a pragmatic module rewrite process, 
    touching on performance, testing, debugging, and long-term maintainability.</p>
  <p>By the end of the workshop, you will have a clear mental model of Rust’s FFI boundaries, know how to design FFI-friendly APIs, 
    have written plenty of (correct) unsafe code, and have a concrete playbook to migrate real modules with confidence.</p>
  <p>The workshop is designed for software developers working in or around C/C++ codebases. Familiarity with Rust basics is helpful, 
    but we’ll introduce the concepts you need as we go.</p>


hero:
  image: /assets/images/workshops/c-to-rust/header-background.jpg
  imageAlt: >-
    A cable-stayed bridge under construction, with two towers and a gap in the middle where the two halves of the deck have not yet been joined.


og:
  image: /assets/images/workshops/c-to-rust/og-image.webp
topics:
  - heading: The basics
    text: >
      We will cover the essentials of FFI-safe Rust: <code>extern "C"</code>, ABI considerations, <code>#[no_mangle]</code>, and when to use <code>repr(C)</code>.


  - heading: Building and linking
    text: >
      We will look at how Rust links C code in practice: the <code>-sys</code> crate pattern, using <code>build.rs</code>, integrating with existing build systems, and generating bindings with bindgen — followed by how to build safe abstractions on top of unsafe bindings.


  - heading: Idiomatic FFI
    text: >
      We will translate common C idioms into idiomatic Rust: iterators instead of manual loops, return values vs out-parameters, vtables vs traits (and when to keep the C shape), strings and encodings (<code>CStr</code> vs <code>str</code>), return codes vs errors, as well as bitflags.


  - heading: "Testing, benchmarks, and sanitizers"
    text: >
      Testing, benchmarks, sanitizers, and more. We will put our FFI code on solid foundations. We will learn how to effectively use tools like Valgrind, sanitizers, and Miri. We will discover their limitations and when to reach for which tool.


quotes:
  - text: Very good format.
    source: Remote attendee
  - text: >-
      Very good, the balance of practical work mixed with bite size new concepts works nicely


    source: Onsite attendee
rustTeam: true
leads:
  - handle: JonasKruckenberg
  - handle: hdoordt
  - handle: marcoow
upcomingDates:
  - date: "2027-03-17"
    endDate: "2027-03-24"
    url: >-
      https://www.tickettailor.com/checkout/view-event/id/9678362/chk/cf6f4d681ff0b520d0450b6f7edcabc0/


    price: 120000
  - date: "2027-06-23"
    endDate: "2027-06-30"
    url: >-
      https://www.tickettailor.com/checkout/view-event/id/9678377/chk/9abe3f12a9f54e309b8c7688a58274fa/


    price: 120000
---
