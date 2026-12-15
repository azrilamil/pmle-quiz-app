export interface CorePrinciple {
  id: string;
  title: string;
  summary: string;
  points: string[];
}

export interface RecommendationArea {
  title: string;
  description: string;
  recommendations: string[];
}

export interface SharedFate {
  google: string[];
  customer: string[];
}

export interface Pillar {
  id: string;
  title: string;
  color: string;
  description: string;
  focusAreas: RecommendationArea[];
  examInsights: string[];
  sharedFate: SharedFate;
}

export interface CrossPillar {
  id: string;
  title: string;
  description: string;
  insights: string[];
}

export const corePrinciples: CorePrinciple[] = [
  {
    id: "effort-staircase",
    title: "The ML Effort Staircase",
    summary: "Always choose the lowest-effort, most managed Google Cloud AI service that satisfies accuracy, latency, and governance constraints.",
    points: [
      "Step 1 (Pre-trained APIs & Foundation Models): Use Document AI, Vision, Speech-to-Text, Translate, or Agent Platform Model Garden models (Gemini, Imagen, Veo) before building custom models.",
      "Step 2 (Low-Code GenAI): Use Agent Studio and Agent Search for prompt design, tool calling, and grounded RAG with citations before training adapters.",
      "Step 3 (In-Warehouse SQL ML): Use BigQuery ML for tabular models, ARIMA_PLUS_XREG forecasting, AI.GENERATE_TEXT, VECTOR_SEARCH, and remote Gemini tuning via CREATE MODEL ... REMOTE WITH CONNECTION (there is no ML.TUNE).",
      "Step 4 & 5 (AutoML -> Custom Training): Use Agent Platform AutoML for labeled tabular/vision/text data, and reserve Custom Training for custom loss functions, PyTorch/JAX/Keras 3 architectures, or multi-node GPU/TPU parallelism."
    ]
  },
  {
    id: "skew-elimination",
    title: "Eliminate Training-Serving Skew by Design",
    summary: "Guarantee that feature definitions, preprocessing statistics, and entity timestamps at serving time match offline training identically.",
    points: [
      "Embed SQL preprocessing (ML.STANDARD_SCALER, ML.ONE_HOT_ENCODER, ML.QUANTILE_BUCKETIZE) inside the BigQuery ML TRANSFORM clause so ML.PREDICT reuses training statistics automatically.",
      "Bake deterministic preprocessing into saved artifacts (Scikit-learn Pipelines, Keras preprocessing layers, or Apache Beam transforms) so raw inference requests receive identical scaling and encoding.",
      "Use Agent Platform Feature Store with point-in-time historical lookups (read_instances_df) during offline training to prevent target leakage and time-travel bias.",
      "Serve low-latency (<10ms) online features from the same Agent Platform Feature Store definitions backed by Bigtable."
    ]
  },
  {
    id: "genai-progression",
    title: "Grounding Before Fine-Tuning",
    summary: "Follow the GenAI adaptation hierarchy: Prompt Engineering & Caching -> Grounding / RAG -> PEFT (LoRA) -> Distillation -> Custom Training.",
    points: [
      "Start with prompt engineering, few-shot examples, and Gemini context caching to reduce latency and token cost on repeated long contexts.",
      "Use RAG (Agent Search for turnkey enterprise ACLs and hybrid search, or Vector Search ScaNN for custom sub-10ms ANN retrieval) whenever facts change frequently or citations are required.",
      "Use Parameter-Efficient Fine-Tuning (PEFT / LoRA) on Gemini or Model Garden open models to adapt tone, domain jargon, or strict JSON schema adherence.",
      "Use Step-by-Step Distillation from Gemini Pro into Gemini Flash for high-QPS low-latency serving, and place Model Armor in front of endpoints with Gen AI evals gating every release."
    ]
  },
  {
    id: "data-centric-io",
    title: "High-Throughput I/O & Accelerator Utilization",
    summary: "Keep GPUs (L4, A100, H100) and Cloud TPUs (v4, v5e, v5p) saturated by removing Cloud Storage and CPU preprocessing bottlenecks.",
    points: [
      "Consolidate millions of small files on Cloud Storage into sharded Parquet, WebDataset, or TFRecord files (100 MB to 200 MB per shard) and pair with Cloud Storage FUSE or Managed Lustre.",
      "Overlap storage reads and decoding using parallel workers and asynchronous prefetching (PyTorch DataLoader workers with pin_memory or tf.data.AUTOTUNE).",
      "Scale multi-node training with PyTorch DDP/FSDP, JAX pmap/shard_map/GSPMD, Megatron-LM, or 3D parallelism on GPUs/TPUs using bfloat16, or Ray on Gemini Enterprise Agent Platform for distributed Python and XGBoost.",
      "Tune expensive training runs with Agent Platform Vizier Bayesian optimization plus MedianAutomatedStoppingConfig, and checkpoint Spot VMs to Cloud Storage."
    ]
  },
  {
    id: "reproducible-mlops",
    title: "Level-2 CI/CD/CT MLOps & Continuous Monitoring",
    summary: "Automate reproducible training, Champion-Challenger validation, canary deployment, and continuous skew/drift/safety monitoring.",
    points: [
      "Orchestrate serverless ML DAGs with Agent Platform Pipelines (KFP v2) over self-managed Kubeflow on GKE, reserving Managed Service for Apache Airflow for cross-enterprise non-ML ETL.",
      "Enforce Champion-Challenger evaluation gates (including sliced fairness metrics and Gen AI evals autoraters) before promoting models in Agent Platform Model Registry.",
      "Deploy progressive canary rollouts on a single Agent Platform Inference endpoint using traffic_split, backed by Cloud Build, Cloud Deploy, Eventarc, and ML Metadata lineage.",
      "Enable Model Monitoring v2 to track training-serving skew, data drift, concept drift, and feature attribution drift, plus Model Armor and trajectory evaluation for GenAI."
    ]
  }
];

export const pillars: Pillar[] = [
  {
    id: "section-1-low-code",
    title: "1. Low-Code AI (13%)",
    color: "#41a1f4",
    description: "Architecting low-code AI solutions (~13% exam weight) with BigQuery ML, Agent Platform AutoML, Pre-trained APIs, and Model Garden foundation models.",
    focusAreas: [
      {
        title: "BigQuery ML & In-Warehouse GenAI (Section 1.1)",
        description: "Training, forecasting, vector search, and Gemini tuning directly in BigQuery SQL.",
        recommendations: [
          "Select LOGISTIC_REG or LINEAR_REG for fast baselines, BOOSTED_TREE_CLASSIFIER / REGRESSOR for nonlinear tabular data, ARIMA_PLUS for univariate time series, and ARIMA_PLUS_XREG when external regressors (weather, promotions) drive forecasts.",
          "Wrap preprocessing functions (ML.STANDARD_SCALER, ML.ONE_HOT_ENCODER, ML.QUANTILE_BUCKETIZE) inside the TRANSFORM clause so ML.PREDICT and ML.FORECAST apply training statistics automatically without skew.",
          "Run in-warehouse GenAI with AI.GENERATE_TEXT and VECTOR_SEARCH (with CREATE VECTOR INDEX), and fine-tune Gemini via CREATE MODEL ... REMOTE WITH CONNECTION OPTIONS(ENDPOINT = ...) AS SELECT followed by ML.EVALUATE (there is no ML.TUNE function).",
          "For sub-50ms streaming inference on Dataflow, export the BigQuery ML model to Cloud Storage and run Apache Beam RunInference (apache_beam.ml.inference.RunInference) inside Dataflow workers."
        ]
      },
      {
        title: "Agent Platform AutoML & Edge Exports (Section 1.1)",
        description: "No-code custom models for tabular, image, text, and video workloads.",
        recommendations: [
          "Use Agent Platform AutoML when labeled domain data exists in Cloud Storage or BigQuery and custom neural architectures are unnecessary.",
          "Configure a chronological time-column split on time-sensitive tabular datasets to prevent future data leakage during training and evaluation.",
          "Optimize for Area Under the Precision-Recall Curve (AUC PR) rather than ROC AUC when positive classes are rare (<1% fraud or defect rate).",
          "Export AutoML Edge models to LiteRT (TF Lite) or Coral Edge TPU when inference must run offline with deterministic latency on mobile or factory devices."
        ]
      },
      {
        title: "Pre-Trained APIs, Model Garden & Gemini Optimization (Section 1.2)",
        description: "Choosing industry APIs, foundation models, and cost/latency controls.",
        recommendations: [
          "Evaluate and pick the right model from Gemini Enterprise Agent Platform Model Garden (Gemini, Imagen, Veo, and Models as a Service) before writing training pipelines.",
          "Use industry-specific APIs over custom models for standard tasks: Vision API for general labeling/OCR, Speech-to-Text (Chirp) for audio, Translate API for localization, and Document AI (Invoice, Form, Layout Parser, Custom Extractor) when preserving tables and key-value hierarchy.",
          "Optimize Gemini applications for cost, latency, and availability using context caching for repeated prefixes, context window management, and batch prediction requests for non-urgent workloads."
        ]
      }
    ],
    examInsights: [
      "If data lives in BigQuery and SQL covers the requirement, BigQuery ML is preferred over exporting data to custom training.",
      "BigQuery ML Gemini supervised tuning uses CREATE MODEL ... REMOTE WITH CONNECTION ... AS SELECT over prompt/label columns; never pick distractors mentioning ML.TUNE.",
      "Document AI Layout Parser preserves headings and tables cleanly as structured chunks for downstream RAG pipelines."
    ],
    sharedFate: {
      google: [
        "Manages serverless SQL ML compute, AutoML architecture search, pre-trained industry APIs, and Model Garden foundation weights.",
        "Handles seasonal decomposition and holiday effects automatically inside ARIMA_PLUS and ARIMA_PLUS_XREG."
      ],
      customer: [
        "Selects chronological splits, encapsulates scalers in TRANSFORM, and chooses imbalance-aware metrics such as AUC PR.",
        "Manages Gemini prompt context windows, context caching TTLs, and batch vs real-time routing."
      ]
    }
  },
  {
    id: "section-2-data-collab",
    title: "2. Data & Model Collaboration (16%)",
    color: "#73daca",
    description: "Collaborating within and across teams to manage data and models (~16% exam weight) across preprocessing, Feature Store, notebooks, and experiments.",
    focusAreas: [
      {
        title: "Preprocessing Scale Selection & Cloud DLP Privacy (Section 2.1)",
        description: "Choosing the right data processing engine and de-identifying PII safely.",
        recommendations: [
          "Pick the preprocessing tool by scale and modality: BigQuery SQL for structured warehouse aggregations, Dataflow (Apache Beam) for serverless streaming/batch transforms, Apache Spark via Dataproc for existing Spark/Hadoop pipelines, and in-memory Python (pandas/polars) only for small exploratory slices.",
          "Use Sensitive Data Protection (Cloud DLP) Deterministic Encryption (CryptoDeterministicConfig) or Format-Preserving Encryption (FPE) when PII must be masked while preserving referential integrity for cross-table joins.",
          "Use Character Masking or Redaction for free-text fields where joins are unnecessary, and Bucketing / Generalization for quasi-identifiers (age, ZIP code)."
        ]
      },
      {
        title: "Agent Platform Feature Store & Point-in-Time Joins (Section 2.1)",
        description: "Consolidating shared features and preventing time-travel target leakage.",
        recommendations: [
          "Consolidate reusable entity features in Gemini Enterprise Agent Platform Feature Store backed by BigQuery offline storage.",
          "Always generate historical training sets via point-in-time lookups (read_instances_df with entity ID and event timestamp) so future feature values never leak into historical labels.",
          "Share identical feature view definitions between offline batch training and online serving to eliminate skew across teams."
        ]
      },
      {
        title: "Managed Notebooks, Experiments & Evaluation (Section 2.2 & 2.3)",
        description: "Securing Colab Enterprise / Workbench and tracking lineage with ML Metadata.",
        recommendations: [
          "Use Colab Enterprise for serverless, managed collaborative notebooks and Agent Platform Workbench instances for persistent custom GPU/container environments.",
          "Enforce notebook security best practices: VPC Service Controls (VPC-SC), Customer-Managed Encryption Keys (CMEK), least-privilege IAM service accounts, idle VM shutdown policies, and pinned custom containers in Artifact Registry.",
          "Prototype with PyTorch, scikit-learn, JAX, and Model Garden open models, logging metrics and lineage in Agent Platform Experiments and Agent Platform ML Metadata.",
          "Evaluate both predictive models (PR/ROC, RMSE, sliced metrics) and GenAI outputs (LLM-as-a-judge autoraters in Gen AI evals)."
        ]
      }
    ],
    examInsights: [
      "If offline accuracy is 99% but production accuracy drops sharply after joining historical tables, fix time-travel leakage with Agent Platform Feature Store point-in-time lookups.",
      "To mask customer IDs while preserving BigQuery join keys across teams, select Cloud DLP Deterministic Encryption.",
      "Use Agent Platform ML Metadata and Experiments to compare runs and trace dataset-to-model lineage across team members."
    ],
    sharedFate: {
      google: [
        "Operates managed Colab Enterprise runtimes, Workbench VMs, BigQuery Feature Store storage, and Cloud DLP detectors.",
        "Records experiment parameters and artifact lineage automatically in Agent Platform ML Metadata."
      ],
      customer: [
        "Configures VPC-SC perimeters, CMEK keys, idle shutdown timers, and least-privilege IAM roles on notebook environments.",
        "Enforces event-timestamp joins and chooses appropriate DLP de-identification transforms per data class."
      ]
    }
  },
  {
    id: "section-3-scaling-training",
    title: "3. Scaling & Training (21%)",
    color: "#eab308",
    description: "Scaling prototypes into ML models (~21% exam weight, the highest-weighted domain) across custom training, distributed parallelism, accelerators, and tuning.",
    focusAreas: [
      {
        title: "Model, Product & Interpretability Selection (Section 3.1)",
        description: "Matching model family, GCP product, and deployment constraints to business goals.",
        recommendations: [
          "Select the model type from problem structure: ARIMA / ARIMA_PLUS_XREG for time series, gradient boosted trees (XGBoost) for tabular data, CNNs/Transformers (PyTorch/JAX) for vision/multimodal, and LLMs for reasoning/generation.",
          "Match product to complexity and team skill: BigQuery ML for SQL teams, AutoML for labeled low-code tasks, and Agent Platform Custom Training or Pipelines for custom losses and distributed compute.",
          "When regulatory or stakeholder interpretability is mandatory, favor linear models, tree ensembles, or explainable architectures rather than opaque black-box ensembles."
        ]
      },
      {
        title: "Data Ingestion, SDKs & Troubleshooting Failures (Section 3.2)",
        description: "Removing small-file I/O bottlenecks and fixing unstable training jobs.",
        recommendations: [
          "Shard millions of small files on Cloud Storage into 100 MB to 200 MB Parquet, WebDataset, or TFRecord files; pair with parallel workers and prefetching (PyTorch DataLoader num_workers/pin_memory or tf.data.AUTOTUNE) and Cloud Storage FUSE or Managed Lustre.",
          "Use Agent Platform Custom Training SDK with prebuilt or Artifact Registry custom containers instead of managing Kubeflow on GKE unless specialized cluster-level control is required.",
          "Troubleshoot training failures systematically: fix NaN / exploding gradients with gradient clipping, lower learning rates, and Layer/Batch Normalization; fix OOM with smaller micro-batches, gradient accumulation, activation checkpointing, or FSDP; fix loss divergence by inspecting corrupted input records."
        ]
      },
      {
        title: "Accelerators, Distributed Parallelism, Vizier & PEFT (Section 3.2 & 3.3)",
        description: "Choosing GPUs vs Cloud TPUs, parallelism strategies, hyperparameter tuning, and model adaptation.",
        recommendations: [
          "Choose accelerators by workload: CPUs for small tabular/scikit-learn jobs; NVIDIA L4 for cost-effective inference/light fine-tuning; A100/H100 GPUs for large PyTorch/LLM training; Cloud TPU v4, v5e, or v5p with XLA and bfloat16 mixed precision for massive JAX/PyTorch pod-scale training.",
          "Select distributed parallelism accurately: PyTorch DDP for replicated data parallelism, PyTorch FSDP or Megatron-LM / 3D parallelism (data + tensor + pipeline) when model states exceed single-GPU HBM, JAX pmap / shard_map / GSPMD on TPUs, and Ray on Gemini Enterprise Agent Platform for distributed Python/XGBoost.",
          "Use Agent Platform Vizier (Bayesian optimization default) with MedianAutomatedStoppingConfig to tune hyperparameters efficiently, and write periodic checkpoints to Cloud Storage when running on Spot VMs.",
          "Apply PEFT (LoRA) on Model Garden models only when prompt engineering and RAG cannot satisfy domain style or structured output requirements."
        ]
      }
    ],
    examInsights: [
      "Low GPU utilization (<25%) on millions of small Cloud Storage images is an I/O bottleneck; fix it by sharding files (100 to 200 MB) and adding parallel DataLoader/prefetch workers rather than buying larger GPUs.",
      "Use bfloat16 on Cloud TPUs and A100/H100 GPUs to reduce memory usage and speed up matrix multiplications without needing dynamic loss scaling.",
      "Always pair Spot / Preemptible workers with frequent Cloud Storage checkpointing so preempted jobs resume cleanly."
    ],
    sharedFate: {
      google: [
        "Provisions NVLink multi-GPU clusters, Cloud TPU v4/v5e/v5p Pods, Vizier optimization services, and Spot VM capacity replacement.",
        "Maintains optimized prebuilt PyTorch, JAX, XGBoost, and vLLM containers in Artifact Registry."
      ],
      customer: [
        "Shards training datasets, implements parallel input prefetching, and selects DDP/FSDP/3D parallelism strategies.",
        "Configures Vizier search spaces, early stopping policies, and persistent Cloud Storage checkpoint handlers."
      ]
    }
  },
  {
    id: "section-4-serving-scaling",
    title: "4. Serving & Scaling Models (20%)",
    color: "#bb9af7",
    description: "Serving and scaling models (~20% exam weight, second-highest domain) across batch/online endpoints, containers, rollouts, private networking, and inference optimization.",
    focusAreas: [
      {
        title: "Serving Topologies, Containers & Model Registry (Section 4.1)",
        description: "Choosing managed endpoints vs Cloud Run vs GKE and versioning artifacts.",
        recommendations: [
          "Use Agent Platform Batch Prediction for offline high-volume scoring, and Agent Platform Inference online endpoints for low-latency managed autoscaling (including scale-to-zero or dedicated GPU/TPU replicas).",
          "Choose Cloud Run for lightweight stateless serverless containers (CPU or single GPU) and GKE when fine-grained Kubernetes scheduling, custom sidecars, or multi-cloud portability are required.",
          "Package PyTorch, XGBoost, or custom inference pre/post-processing logic in prebuilt or Custom Prediction Routine (CPR) / custom Docker containers, and register immutable versions and aliases in Agent Platform Model Registry."
        ]
      },
      {
        title: "Rollout Strategies, Online Features & Private Endpoints (Section 4.1 & 4.2)",
        description: "Safe traffic splitting, sub-10ms online features, and VPC-isolated serving.",
        recommendations: [
          "Implement canary deployments and A/B tests on a single Agent Platform Inference endpoint by assigning traffic_split percentages across multiple DeployedModels without changing client URLs.",
          "Fetch real-time features at <10ms latency from Agent Platform Feature Store Online Serving (Bigtable) and combine with deterministic in-container preprocessing.",
          "Use Private Endpoints with Private Service Connect (PSC) or VPC peering when predictions must stay strictly inside a private VPC or cross-premises Cloud Interconnect network."
        ]
      },
      {
        title: "Serving Hardware & Production Optimization (Section 4.2)",
        description: "Maximizing throughput and cutting inference latency across GPU, TPU, and Edge.",
        recommendations: [
          "Serve open-weight LLMs (such as DeepSeek-V3.2 and Gemma 3) from Model Garden using optimized vLLM containers with continuous batching and tensor/pipeline parallelism across GPUs.",
          "Use NVIDIA Triton Inference Server with dynamic batching and concurrent model execution to pack sparse real-time requests into dense GPU mini-batches.",
          "Apply post-training quantization (FP16 or INT8), weight pruning, or TensorRT compilation to shrink memory footprint and accelerate latency on GPU, CPU, TPU, or LiteRT edge targets."
        ]
      }
    ],
    examInsights: [
      "Private Service Connect (PSC) is the modern, scalable mechanism for private Agent Platform Inference endpoints without CIDR overlap issues across VPCs.",
      "Single-endpoint traffic_split allows zero-downtime canary rollouts and instant rollback by shifting traffic back to 100% Champion.",
      "Use dynamic batching (Triton) or continuous batching (vLLM) before scaling out more GPU replicas when GPU utilization during online inference is low."
    ],
    sharedFate: {
      google: [
        "Manages Agent Platform Inference autoscaling, traffic splitting, PSC private endpoint routing, and Bigtable Feature Store online nodes.",
        "Provides pre-tuned vLLM and Triton serving containers in Model Garden and Artifact Registry."
      ],
      customer: [
        "Defines health/readiness probes, min/max replica bounds, concurrency targets, and custom pre/post-processing handlers.",
        "Validates quantization accuracy trade-offs and manages Model Registry version promotions."
      ]
    }
  },
  {
    id: "section-5-mlops-pipelines",
    title: "5. MLOps Pipelines (18%)",
    color: "#f87171",
    description: "Automating and orchestrating ML pipelines (~18% exam weight) with serverless KFP v2, Airflow, Ray, validation gates, and CI/CD/CT.",
    focusAreas: [
      {
        title: "Orchestration Engine Selection (Section 5.1)",
        description: "Choosing Agent Platform Pipelines, Managed Airflow, or Ray on Agent Platform.",
        recommendations: [
          "Choose Agent Platform Pipelines (serverless Kubeflow Pipelines v2) for modular ML DAGs across BigQuery ML, PyTorch, JAX, and XGBoost with zero GKE cluster ops.",
          "Choose Managed Service for Apache Airflow (Cloud Composer) when enterprise orchestration spans non-ML ETL systems across databases and SaaS tools, invoking Agent Platform Pipelines for ML steps.",
          "Choose Ray on Gemini Enterprise Agent Platform for interactive or distributed Python workflows (Ray Data, Ray Train, distributed XGBoost)."
        ]
      },
      {
        title: "Validation, Consistent Preprocessing & Champion-Challenger Gates (Section 5.1)",
        description: "Preventing bad data or degraded models from reaching production.",
        recommendations: [
          "Run automated data schema validation and anomaly checks at pipeline entry to catch missing columns, null spikes, or type drift before training consumes compute.",
          "Keep preprocessing identical between training and serving using BigQuery TRANSFORM, Apache Beam transforms, or exported pipeline artifacts.",
          "Insert a Champion-Challenger evaluation component (sliced metrics or Gen AI evals) before Model Registry promotion so degraded models never deploy automatically.",
          "Enable KFP execution caching on deterministic steps (ingestion, preprocessing) to speed up iteration, and disable caching on steps fetching unpinned live external state."
        ]
      },
      {
        title: "Retraining Policies & CI/CD/CT Automation (Section 5.2)",
        description: "Triggering continuous training and automating GitOps delivery.",
        recommendations: [
          "Pick the right retraining trigger policy: schedule-based for predictable seasonal cycles, drift-based when Model Monitoring alerts on skew/drift, and performance-based when ground-truth labels confirm accuracy decay.",
          "Wire Cloud Build and Cloud Deploy for automated component testing, container builds, and pipeline template releases on Git commits.",
          "Use Eventarc and Pub/Sub triggers (listening to Cloud Storage object finalize or Model Monitoring alerts) to start Agent Platform Pipeline retraining runs automatically."
        ]
      }
    ],
    examInsights: [
      "Serverless Agent Platform Pipelines (KFP v2) bills per step execution and replaces self-managed Kubeflow on GKE in almost every scenario.",
      "Always place an automated Champion-Challenger evaluation gate between training and production endpoint deployment.",
      "Use execution caching carefully: disable it on steps pulling latest external data or timestamps so retraining does not replay stale cached outputs."
    ],
    sharedFate: {
      google: [
        "Runs serverless KFP v2 step containers, manages Managed Airflow/Ray infrastructure, and delivers Eventarc/Pub/Sub triggers reliably.",
        "Tracks every pipeline artifact, parameter, and metric automatically in Agent Platform ML Metadata."
      ],
      customer: [
        "Authors modular KFP components, defines Champion-Challenger slice thresholds, and manages GitOps CI/CD in Cloud Build / Cloud Deploy.",
        "Selects schedule vs drift vs performance retraining policies and caching flags per component."
      ]
    }
  },
  {
    id: "section-6-monitoring-security",
    title: "6. Monitoring & AI Security (13%)",
    color: "#a9b1d6",
    description: "Monitoring AI solutions (~13% exam weight) covering Model Armor security, Responsible AI, Explainable AI, Model Monitoring v2, and Gen AI evals.",
    focusAreas: [
      {
        title: "AI Security & Model Armor Guardrails (Section 6.1)",
        description: "Defending endpoints against prompt injection, jailbreaks, and data exfiltration.",
        recommendations: [
          "Deploy Google Cloud Model Armor as a low-latency inspection proxy in front of LLM endpoints to intercept prompt injection, jailbreak attempts, malicious URLs, and sensitive PII exfiltration.",
          "Combine Model Armor with Regex filters, Cloud DLP redaction, and foundation model safety filters to prevent unintentional exposure of training data or enterprise secrets.",
          "Enforce strict document ACL metadata filtering in Agent Search / Vector Search so users only retrieve chunks they are authorized to read."
        ]
      },
      {
        title: "Responsible AI & Explainable AI Attributions (Section 6.1)",
        description: "Auditing fairness metrics and selecting the right Explainable AI method.",
        recommendations: [
          "Evaluate subgroup fairness continuously using demographic parity, equal opportunity, and sliced False Positive / False Negative Rates across protected attributes rather than relying on aggregate accuracy.",
          "Use the Learning Interpretability Tool (LIT) for interactive token salience and counterfactual probes on NLP and generative models.",
          "Select the Agent Platform Explainable AI attribution method by model type: Sampled Shapley for tree ensembles and tabular models (XGBoost, sklearn); Integrated Gradients for differentiable neural networks (PyTorch, TensorFlow); XRAI for computer vision image region attributions."
        ]
      },
      {
        title: "Model Monitoring v2 & Gen AI Evals (Section 6.2)",
        description: "Detecting skew/drift in production and evaluating LLM/agent trajectories.",
        recommendations: [
          "Configure Model Monitoring v2 on Agent Platform to detect training-serving skew (live inputs vs training baseline), data drift (input feature shift over time), concept drift (changing relationship between features and target labels), and feature attribution drift.",
          "Control monitoring cost and latency on high-QPS endpoints by lowering the request sampling rate (e.g., 10%) and running scheduled evaluation jobs hourly or daily.",
          "Evaluate generative AI and agentic workflows with Agent Platform Gen AI evals using LLM-as-a-judge autorater metrics (Groundedness, Fulfillment, Fluency, Safety) and Trajectory Evaluation (tool-call precision, recall, and execution sequence) instead of relying solely on ROUGE/BLEU."
        ]
      }
    ],
    examInsights: [
      "Explainable AI triad: Trees/Tabular = Sampled Shapley; Differentiable Neural Networks = Integrated Gradients; Images/Regions = XRAI.",
      "Concept drift occurs when P(Y|X) changes (for example, customer purchasing behavior shifts even though input demographics look unchanged), requiring ground-truth label feedback to detect.",
      "Use Trajectory Evaluation in Gen AI evals when verifying whether an LLM agent chose the right tools in the right order."
    ],
    sharedFate: {
      google: [
        "Operates Model Armor inspection engines, Model Monitoring v2 divergence jobs (Jensen-Shannon / L-infinity), and Gen AI evals autoraters.",
        "Logs asynchronous online prediction samples to BigQuery and computes Explainable AI attributions."
      ],
      customer: [
        "Defines training baseline schemas, sampling rates, alert thresholds, and Pub/Sub retraining webhooks.",
        "Audits demographic parity / equal opportunity fairness slices and defines golden evaluation rubrics."
      ]
    }
  }
];

export const crossPillars: CrossPillar[] = [
  {
    id: "diagnostic-symptoms",
    title: "High-Yield Exam Diagnostic Lookup",
    description: "Symptom-to-remediation cheat sheet for troubleshooting training, serving, and GenAI failures.",
    insights: [
      "**High Training Accuracy (99%), Low Validation Accuracy (62%)**: Overfitting. Fix with L1/L2 regularization, Dropout, Data Augmentation, Early Stopping, or simplifying model capacity.",
      "**Low Training Accuracy (58%), Low Validation Accuracy (56%)**: Underfitting (high bias). Fix by increasing model capacity, adding richer features, training longer, or reducing regularization.",
      "**Great Offline Validation (98%), Terrible Production Accuracy (55%)**: Training-Serving Skew or Time-Travel Target Leakage. Fix with BigQuery ML TRANSFORM, baked preprocessing layers, or Agent Platform Feature Store point-in-time lookups.",
      "**Low GPU Utilization (<20%) During Custom Training**: Storage / CPU I/O Bottleneck. Fix by converting small files to sharded Parquet, WebDataset, or TFRecord files (100 MB to 200 MB) with parallel DataLoader workers or tf.data.AUTOTUNE prefetching.",
      "**NaN Loss or OOM During Custom Training**: Exploding Gradients or memory exhaustion. Fix NaN with gradient clipping, lower learning rate, and data validation; fix OOM with smaller micro-batches, gradient accumulation, bfloat16, or PyTorch FSDP.",
      "**Prompt Injection, Jailbreak, or Stale Hallucinated Facts**: Missing guardrails or grounding. Fix hallucinations with Agent Search / Vector Search RAG grounding and Gen AI evals; block prompt injections and PII leaks with Google Cloud Model Armor."
    ]
  },
  {
    id: "genai-naming-bridge",
    title: "GenAI & June 2026 Service Bridge",
    description: "GenAI adaptation rules plus the June 2026 Agent Platform and Vertex AI naming map.",
    insights: [
      "**Adaptation Hierarchy**: Follow Prompt Engineering + Context Caching -> Grounding / RAG (Agent Search or Vector Search ScaNN) -> PEFT (LoRA) for format/style -> Step-by-Step Distillation (Gemini Pro -> Flash) -> Custom Training.",
      "**Turnkey RAG vs Custom ANN**: Choose Agent Search for turnkey enterprise PDFs/BigQuery/Jira with built-in hybrid ranking and document ACLs; choose Vector Search (ScaNN) for custom sub-10ms ANN over tens of millions of embeddings.",
      "**Model Garden Open-Weight Serving**: Serve open-weight models (DeepSeek-V3.2, Gemma 3, Mistral) on Agent Platform Inference using optimized vLLM containers with continuous batching and tensor/pipeline parallelism.",
      "**Agent Platform Naming Map (June 2026)**: Gemini Enterprise Agent Platform maps to Vertex AI; Agent Studio maps to Vertex AI Studio; Agent Search maps to Vertex AI Search; Agent Platform Inference maps to Vertex AI Prediction/Endpoints.",
      "**MLOps & Compute Naming Map (June 2026)**: Agent Platform Pipelines maps to Vertex AI Pipelines; Agent Platform Feature Store maps to Vertex AI Feature Store; Ray on Gemini Enterprise Agent Platform maps to Vertex AI Ray; Managed Service for Apache Airflow maps to Cloud Composer; AI.GENERATE_TEXT succeeds ML.GENERATE_TEXT in BigQuery ML."
    ]
  },
  {
    id: "responsible-ai-fairness",
    title: "Responsible AI, Fairness & Governance",
    description: "Fairness metrics, interpretability, audit lineage, and perimeter security across all 6 domains.",
    insights: [
      "**Subgroup Fairness Metrics**: Never rely solely on aggregate accuracy or ROC AUC; evaluate demographic parity, equal opportunity, and sliced FPR/FNR across protected groups inside your KFP evaluation gate.",
      "**Interpretability & Counterfactuals (LIT + Explainable AI)**: Use LIT (Learning Interpretability Tool) for NLP/LLM salience and counterfactual testing, paired with Sampled Shapley (trees/tabular), Integrated Gradients (neural nets), and XRAI (images).",
      "**Audit Lineage (Agent Platform ML Metadata + Model Registry)**: Log dataset URIs, hyperparameters, evaluation slices, and Champion-Challenger approvals automatically for regulated auditability.",
      "**Perimeter & Data Security (VPC-SC + CMEK + Cloud DLP + Model Armor)**: Protect notebooks, BigQuery, and Cloud Storage inside a VPC Service Controls perimeter with CMEK, de-identify joinable PII with Cloud DLP Deterministic Encryption, and filter LLM traffic with Model Armor."
    ]
  }
];
