---
title: Quick Start
description: Get started with CE Cloud Platform — sign in, create an instance, and connect over SSH.
---

Welcome to **CE Cloud Platform**. Follow these steps to launch your first virtual machine.

## 1. Sign in to the Console

Open the [CE Cloud Console](https://cloud.ce.kmitl.ac.th) and sign in with your CE KMITL account.

<!-- TODO: Add login instructions / SSO details -->

## 2. Add an SSH Keypair

Before launching an instance, register or generate an SSH keypair so you can connect securely.

<!-- TODO: Add SSH keypair creation/import steps -->

## 3. Launch an Instance

1. Navigate to **Compute → Instances** and click **Add Instance**.
2. Select a **Template** (OS image) and **Compute Offering**.
3. Choose your **Network** and attach your **SSH Keypair**.
4. Launch the instance.

<!-- TODO: Add recommended templates, offerings, and resource limits -->

## 4. Configure Network & Firewall

<!-- TODO: Add isolated network, egress/ingress firewall rules, and port forwarding steps -->

## 5. Connect via SSH

```bash
ssh <username>@<public-ip>
```

<!-- TODO: Add default username per OS template and troubleshooting tips -->
