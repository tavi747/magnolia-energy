# TODO

- [ ] Check why the panel's full refresh (`GET /api/magnolia_energy/state`) takes about 3.3 s on the real
  Home Assistant right after a meter is saved. The save itself takes about 50 ms, and the same request
  answers in about 20 ms in a test install with 3,200 sensors. Since PR #28 the panel no longer waits
  for it, but the delay itself is not explained yet: check whether it is also slow when nothing was just
  saved, and what Home Assistant is busy with at that moment.
