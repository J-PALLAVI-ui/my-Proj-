"""Comprehensive tests for Live Current-Time Itinerary, Nearby Discovery & Automatic Recalibration (Scenarios A–G)."""
from fastapi.testclient import TestClient


def test_tokyo_clock_endpoint(client: TestClient):
    r = client.get("/api/v1/trip/clock")
    assert r.status_code == 200
    data = r.json()
    assert data["timezone"] == "Asia/Tokyo"
    assert data["utc_offset"] == "+09:00"
    assert len(data["tokyo_time"]) == 5 and ":" in data["tokyo_time"]
    assert len(data["tokyo_date"]) == 10


def test_scenario_a_dynamic_start_times_not_hardcoded(client: TestClient):
    # Start at 09:00 JST
    r1 = client.post("/api/v1/trip/plan", json={
        "start_location": "Kawaguchiko Station",
        "place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "time_budget_min": 300,
    })
    assert r1.status_code == 200
    p1 = r1.json()
    assert p1["feasible"] is True
    assert p1["timezone"] == "Asia/Tokyo"
    assert p1["departure_time"] == "09:00"
    assert p1["steps"][0]["start"] == "09:00"

    # Start at 11:30 JST -> must begin at 11:30, never hardcoded 09:30
    r2 = client.post("/api/v1/trip/plan", json={
        "start_location": "Kawaguchiko Station",
        "place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "11:30",
        "time_budget_min": 300,
    })
    assert r2.status_code == 200
    p2 = r2.json()
    assert p2["departure_time"] == "11:30"
    assert p2["steps"][0]["start"] == "11:30"
    assert p1["steps"][0]["start"] != p2["steps"][0]["start"]


def test_scenario_b_early_completion_and_nearby_discovery(client: TestClient):
    # User completes Oishi Park at 09:40 instead of 10:20 -> 40 minutes ahead!
    # Nearby discovery must use Oishi Park's coordinates, NOT Kawaguchiko Station!
    r = client.get("/api/v1/discovery/nearby", params={
        "current_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "visit_date": "2026-12-01",
        "now_time": "09:40",
        "remaining_minutes": 180,
        "kind": "all",
        "page": 1,
        "page_size": 8,
    })
    assert r.status_code == 200
    data = r.json()
    assert data["origin"]["place_id"] == "kawaguchiko_oishi_park"
    assert abs(data["origin"]["lat"] - 35.5236) < 0.01
    assert data["total_matching"] > 3
    assert len(data["items"]) >= 3
    # Ensure Oishi Park itself is excluded
    assert all(it["place_id"] != "kawaguchiko_oishi_park" for it in data["items"])
    # Check required fields on each suggestion
    for it in data["items"]:
        assert it["name_en"]
        assert it["image_url"]
        assert it["distance_km"] >= 0
        assert it["travel_minutes"] > 0
        assert it["suggested_visit_minutes"] >= 15
        assert "status" in it["open"]
        assert "source" in it["crowd"]
        assert it["transport_option"]
    # Check What's Next category highlights (viewpoints, hidden gems, cafes, shops, parks)
    hl = data["whats_next_highlights"]
    assert hl["viewpoint"] is not None
    assert hl["hidden_gem"] is not None
    assert hl["cafe"] is not None
    assert hl["shop"] is not None

    # Pagination (Show More) returns distinct places on page 2
    r_p2 = client.get("/api/v1/discovery/nearby", params={
        "current_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "visit_date": "2026-12-01",
        "now_time": "09:40",
        "remaining_minutes": 180,
        "page": 2,
        "page_size": 4,
    })
    p1_ids = {i["place_id"] for i in data["items"][:4]}
    p2_ids = {i["place_id"] for i in r_p2.json()["items"]}
    assert p2_ids and p1_ids.isdisjoint(p2_ids)


def test_scenario_c_late_completion_recalculates_and_trims_optional(client: TestClient):
    # Plan 5h trip starting 09:00 (deadline 14:00)
    plan_res = client.post("/api/v1/trip/plan", json={
        "start_location": "Kawaguchiko Station",
        "place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "time_budget_min": 300,
    }).json()

    sights = [s for s in plan_res["steps"] if s["step_type"] == "SIGHTSEEING"]
    first_sight = sights[0]
    completed = [s for s in plan_res["steps"] if s["step_number"] <= first_sight["step_number"]]
    # User spent 25 minutes longer than planned at Oishi Park
    delayed_end_min = first_sight["end_min"] + 25
    delayed_hhmm = f"{delayed_end_min // 60:02d}:{delayed_end_min % 60:02d}"

    pending = [it for it in plan_res["items_spec"] if not (it["kind"] == "place" and it.get("place_id") == first_sight["place_id"])]
    rec_res = client.post("/api/v1/trip/recalculate", json={
        "start_location": "Kawaguchiko Station",
        "current_place_id": first_sight["place_id"],
        "primary_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "now_time": delayed_hhmm,
        "deadline_time": plan_res["deadline"],
        "completed_steps": completed,
        "pending_items": pending,
        "action": "recalculate",
        "auto_adjust_optional": True,
    })
    assert rec_res.status_code == 200
    updated = rec_res.json()
    assert updated["feasible_transport"] is True
    # Completed steps are preserved
    comp_out = [s for s in updated["steps"] if s.get("status") == "completed"]
    assert len(comp_out) == len(completed)
    # Upcoming steps start at or after delayed_hhmm (never suggesting departed earlier buses!)
    upcoming = [s for s in updated["steps"] if s.get("status") == "upcoming"]
    assert upcoming[0]["start_min"] >= delayed_end_min
    # Monotonic non-overlapping schedule
    for a, b in zip(upcoming, upcoming[1:]):
        assert a["end_min"] <= b["start_min"]


def test_scenario_d_and_e_add_destination_vs_continue_original(client: TestClient):
    plan_res = client.post("/api/v1/trip/plan", json={
        "start_location": "Kawaguchiko Station",
        "place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "time_budget_min": 360,
    }).json()
    first_sight = next(s for s in plan_res["steps"] if s["step_type"] == "SIGHTSEEING")
    completed = [s for s in plan_res["steps"] if s["step_number"] <= first_sight["step_number"]]
    pending = [it for it in plan_res["items_spec"] if not (it["kind"] == "place" and it.get("place_id") == first_sight["place_id"])]

    # Scenario D: User adds Kawaguchiko Natural Living Center (nearby craft shop & cafe)
    r_add = client.post("/api/v1/trip/recalculate", json={
        "start_location": "Kawaguchiko Station",
        "current_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "now_time": "09:50",
        "deadline_time": plan_res["deadline"],
        "completed_steps": completed,
        "pending_items": pending,
        "action": "add_stop",
        "target_place_id": "kawaguchiko_living_center",
        "target_minutes": 35,
    })
    assert r_add.status_code == 200
    j_add = r_add.json()
    sight_ids = [s["place_id"] for s in j_add["steps"] if s["step_type"] == "SIGHTSEEING"]
    assert "kawaguchiko_living_center" in sight_ids
    # No duplicate destinations!
    assert len(sight_ids) == len(set(sight_ids))

    # Scenario E: User continues original plan -> no extra destination added
    r_cont = client.post("/api/v1/trip/recalculate", json={
        "start_location": "Kawaguchiko Station",
        "current_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "09:00",
        "now_time": "09:50",
        "deadline_time": plan_res["deadline"],
        "completed_steps": completed,
        "pending_items": pending,
        "action": "continue",
    })
    assert r_cont.status_code == 200
    j_cont = r_cont.json()
    orig_sight_ids = [s["place_id"] for s in plan_res["steps"] if s["step_type"] == "SIGHTSEEING"]
    cont_sight_ids = [s["place_id"] for s in j_cont["steps"] if s["step_type"] == "SIGHTSEEING"]
    assert cont_sight_ids == orig_sight_ids


def test_scenario_f_only_30_minutes_left_filters_infeasible_places(client: TestClient):
    r = client.get("/api/v1/discovery/nearby", params={
        "current_place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "visit_date": "2026-12-01",
        "now_time": "14:30",
        "remaining_minutes": 30,
        "only_feasible": True,
        "page_size": 20,
    })
    assert r.status_code == 200
    data = r.json()
    for it in data["items"]:
        # Must NEVER suggest a destination requiring >= 30 min (let alone 45 min) of travel!
        assert it["travel_minutes"] <= 15
        assert it["travel_minutes"] + it["suggested_visit_minutes"] <= 30


def test_dynamic_meals_and_skip_meal(client: TestClient):
    r = client.post("/api/v1/trip/plan", json={
        "start_location": "Kawaguchiko Station",
        "place_id": "kawaguchiko_oishi_park",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "08:30",
        "time_budget_min": 360,
        "meals": {"breakfast": True, "lunch": True, "dinner": False},
        "food_styles": ["Vegetarian", "Hoto noodles"],
        "food_experience": "vegetarian",
    })
    assert r.status_code == 200
    p = r.json()
    meal_steps = [s for s in p["steps"] if s["step_type"] == "MEAL"]
    meal_types = {m["meal_type"] for m in meal_steps}
    assert {"breakfast", "lunch"} <= meal_types
    for m in meal_steps:
        assert m["venue"] is None and m["venue_status"] == "NO_VERIFIED_DATA"
        assert m["recommended_categories"]

    # Skip lunch -> recalculated without lunch
    r_skip = client.post("/api/v1/trip/recalculate", json={
        "start_location": "Kawaguchiko Station",
        "mode": "fujikyu_bus",
        "date": "2026-12-01",
        "departure_time": "08:30",
        "now_time": "08:30",
        "deadline_time": p["deadline"],
        "completed_steps": [],
        "pending_items": p["items_spec"],
        "action": "skip_meal",
        "meal_type": "lunch",
    })
    assert r_skip.status_code == 200
    meals_after = [s for s in r_skip.json()["steps"] if s["step_type"] == "MEAL"]
    assert all(m["meal_type"] != "lunch" for m in meals_after)
