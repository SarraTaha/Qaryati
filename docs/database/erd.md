# Initial Data Model

This document records the initial entities. The visual ERD and exact migration definitions will be completed before feature implementation.

## Entities

- `users`: account identity, password hash, status, and timestamps.
- `roles`: `ADMIN`, `EDITOR`, and `VIEWER` roles.
- `user_roles`: many-to-many user and role association.
- `refresh_tokens`: hashed refresh-token sessions and revocation data.
- `governorates`: Arabic and English governorate names.
- `villages`: current identity, administration, coordinates, area, elevation, overview, workflow state, and audit fields.
- `village_names`: alternative, historical, former, and transliterated names.
- `village_relationships`: nearby or otherwise related village relationships.
- `sources`: bibliographic and web reference metadata.
- `population_records`: population value, reference year or date, source, notes, and audit fields.
- `historical_events`: dated or year-based village timeline entries.
- `landmarks`: notable sites with type and optional coordinates.
- `heritage_items`: cultural practices, foods, crafts, and related heritage.
- `economic_activities`: agriculture, crafts, industries, and other activities.
- `facilities`: schools, clinics, libraries, community centers, parks, and sports facilities.
- `audit_logs`: actor, action, entity identity, previous values, new values, time, and correlation ID.

## Key relationships

```text
governorates 1 ---- * villages
villages     1 ---- * village_names
villages     1 ---- * population_records
villages     1 ---- * historical_events
villages     1 ---- * landmarks
villages     1 ---- * heritage_items
villages     1 ---- * economic_activities
villages     1 ---- * facilities
villages     * ---- * villages (through village_relationships)
users        * ---- * roles (through user_roles)
sources      1 ---- * sourced domain records
users        1 ---- * audit_logs
```

## Initial constraints

- Village Arabic current name and governorate are required.
- Latitude is between -90 and 90; longitude is between -180 and 180.
- Population is non-negative.
- Population reference year cannot be in the future.
- Population records are unique by village, reference year, and source.
- Role names and user emails are unique.
- Important sourced records require a valid source before verification.
- Mutable primary entities use optimistic versioning and soft deletion where recovery or provenance is important.

## Initial indexes

- Village Arabic and English current names.
- Village governorate ID.
- Population village ID and reference year.
- Historical-event village ID and event year.
- Landmark village ID and type.
- Facility village ID and type.
- Audit entity type and entity ID.

Additional indexes require query evidence or measured performance results.
