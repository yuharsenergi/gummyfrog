import type { DiagramCollection, DiagramKind, WorkspaceFile } from '../types/plantuml';

export interface DiagramTemplate {
  id: string;
  name: string;
  kind: Exclude<DiagramKind, 'unknown'>;
  filename: string;
  description: string;
  code: string;
}

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'sequence-auth',
    name: 'Sequence Diagram',
    kind: 'sequence',
    filename: 'auth-flow.puml',
    description: 'Local staging login and token verification flow',
    code: `@startuml
title Local Staging Authentication Flow
autonumber

actor "User" as user
participant "Web App" as app
participant "Auth API" as auth
database "PostgreSQL" as db

user -> app: Submit username & password
activate app
app -> auth: POST /api/login
activate auth
auth -> db: Look up user account
activate db
db --> auth: User record + password hash
deactivate db

alt Valid credentials
  auth --> app: 200 OK (JWT Token)
  app -> app: Store local session
  app --> user: Show Dashboard
else Invalid password
  auth --> app: 401 Unauthorized
  app --> user: Show error message
end

deactivate auth
deactivate app

note right of auth: Runs 100% offline on local network
@enduml`,
  },
  {
    id: 'activity-deploy',
    name: 'Activity / Flowchart',
    kind: 'activity',
    filename: 'deploy-pipeline.puml',
    description: 'Offline build and staging release pipeline',
    code: `@startuml
title Offline Release Pipeline
start
:Checkout code from local Git;
:Install dependencies from cache;
if (Lint & unit tests pass?) then (Yes)
  :Build production bundle;
  :Copy artifacts to staging server;
  repeat
    :Check health endpoint;
  repeat while (Service not ready?)
  :Switch traffic to new release;
else (No)
  :Send failure alert to team;
  stop
endif
:Record version in changelog;
stop
@enduml`,
  },
  {
    id: 'class-order',
    name: 'Class Diagram',
    kind: 'class',
    filename: 'order-domain.puml',
    description: 'Order and payment domain model',
    code: `@startuml
title Order Domain Model

class Order {
  +id: string
  +createdAt: Date
  -status: OrderStatus
  +calculateTotal(): number
  +markPaid(): void
}

class OrderItem {
  +sku: string
  +qty: number
  +unitPrice: number
  +subtotal(): number
}

interface PaymentGateway {
  +charge(amount: number): boolean
  +refund(txId: string): void
}

class LocalTransferPayment {
  +bankCode: string
  +charge(amount: number): boolean
  +refund(txId: string): void
}

enum OrderStatus {
  PENDING
  PAID
  SHIPPED
  CANCELLED
}

Order "1" *-- "1..*" OrderItem : contains
Order --> OrderStatus : status
LocalTransferPayment ..|> PaymentGateway : implements
Order --> PaymentGateway : processes
@enduml`,
  },
  {
    id: 'er-schema',
    name: 'ER Diagram',
    kind: 'class',
    filename: 'database-schema.puml',
    description: 'Inventory relational database schema',
    code: `@startuml
title Inventory Database Schema

entity users {
  * id: uuid
  --
  + email: varchar
  + full_name: varchar
  + role: varchar
}

entity warehouses {
  * id: uuid
  --
  + code: varchar
  + location: varchar
}

entity items {
  * id: uuid
  --
  + sku: varchar
  + name: varchar
  + stock: integer
}

entity stock_logs {
  * id: uuid
  --
  + delta: integer
  + created_at: timestamp
}

users ||--o{ stock_logs : records
warehouses ||--o{ items : stores
items ||--o{ stock_logs : history
@enduml`,
  },
  {
    id: 'component-arch',
    name: 'Component Diagram',
    kind: 'component',
    filename: 'staging-architecture.puml',
    description: 'Air-gapped local server architecture',
    code: `@startuml
title Air-Gapped Staging Architecture

package "Client Browser" {
  [React SPA] as spa
  [Local File API] as fs
}

package "Internal LAN" {
  [Reverse Proxy] as proxy
  [App Server] as api
  [Worker Service] as worker
  database "Local DB" as db
  queue "Job Queue" as q
}

spa --> fs : Read / Write .puml
spa --> proxy : HTTPS LAN
proxy --> api : Forward /api
api --> db : SQL Query
api --> q : Enqueue job
q --> worker : Process task
worker --> db : Update status
@enduml`,
  },
  {
    id: 'usecase-portal',
    name: 'Use Case Diagram',
    kind: 'usecase',
    filename: 'portal-usecase.puml',
    description: 'User interactions for documentation portal',
    code: `@startuml
title Documentation Portal Use Cases

actor "Engineer" as eng
actor "Reviewer" as rev

rectangle "PUML Studio Offline" {
  usecase "Create Diagram" as UC1
  usecase "Load Local Folder" as UC2
  usecase "Export PNG / SVG" as UC3
  usecase "Review Design" as UC4
  usecase "Save Revision" as UC5
}

eng --> UC1
eng --> UC2
eng --> UC3
eng --> UC5
rev --> UC4
rev --> UC3
UC1 ..> UC5 : <<include>>
@enduml`,
  },
  {
    id: 'state-ticket',
    name: 'State Diagram',
    kind: 'state',
    filename: 'ticket-lifecycle.puml',
    description: 'Work item status transitions',
    code: `@startuml
title Ticket Lifecycle

[*] --> Draft
Draft --> Open : Submit
Open --> InProgress : Assign
InProgress --> Review : Open PR
Review --> InProgress : Changes requested
Review --> Done : Approved
Open --> Cancelled : Close
Done --> [*]
Cancelled --> [*]
@enduml`,
  },
  {
    id: 'mindmap-plan',
    name: 'MindMap',
    kind: 'mindmap',
    filename: 'roadmap-offline.puml',
    description: 'Feature mindmap for offline documentation',
    code: `@startmindmap
title PUML Studio Roadmap
* PUML Studio Offline
** Editor
*** Syntax highlight
*** Line numbers
*** Auto-indent
** Diagrams
*** Sequence & Activity
*** Class & ER
*** Component & State
** Local Files
*** Open directory
*** Save .puml directly
*** Export PNG & SVG
@endmindmap`,
  },
];

export function createInitialCollections(): DiagramCollection[] {
  const now = Date.now();
  return [
    {
      id: 'col-core',
      name: 'Auth & Workflows',
      collapsed: false,
      createdAt: now - 120_000,
      source: 'workspace',
    },
    {
      id: 'col-architecture',
      name: 'Architecture & Models',
      collapsed: false,
      createdAt: now - 60_000,
      source: 'workspace',
    },
  ];
}

export function createInitialWorkspaceFiles(): WorkspaceFile[] {
  const now = Date.now();
  const entries = [
    { tpl: DIAGRAM_TEMPLATES[0], colId: 'col-core', colName: 'Auth & Workflows' },
    { tpl: DIAGRAM_TEMPLATES[1], colId: 'col-core', colName: 'Auth & Workflows' },
    { tpl: DIAGRAM_TEMPLATES[2], colId: 'col-architecture', colName: 'Architecture & Models' },
    { tpl: DIAGRAM_TEMPLATES[4], colId: 'col-architecture', colName: 'Architecture & Models' },
  ];
  return entries.map(({ tpl, colId, colName }, idx) => ({
    id: `tpl-${tpl.id}`,
    name: tpl.filename,
    path: `${colName}/${tpl.filename}`,
    content: tpl.code,
    savedContent: tpl.code,
    updatedAt: now - idx * 60_000,
    source: 'workspace' as const,
    collectionId: colId,
  }));
}
