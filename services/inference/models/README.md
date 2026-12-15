# Private artifacts

Provision `scaler.joblib`, `classifier.joblib` and `regressor.joblib` here from the preserved source or an approved private registry. Their expected SHA-256 digests are in `../model-manifest.json`. Local migration copies are present but ignored by Git. The loader checks all hashes before deserializing any artifact.

Keep production mounts read-only and access restricted. Never accept model uploads or serve this directory through a web server. A matching hash establishes identity against this repository's manifest, not independent provenance or scientific validation. Original training-time dependency metadata is incomplete.
