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
    summary: "Always select the lowest-effort, most managed Google Cloud AI service that satisfies business, latency, and customization constraints.",
    points: [
      "Tier 1 (Zero Training): Pre-trained Cloud AI APIs (Vision, Speech, Translation, Document AI, Natural Language) and Gemini APIs for standard tasks with no labeled data.",
      "Tier 2 (SQL-First ML): BigQuery ML for structured tabular data, forecasting (ARIMA_PLUS_XREG), recommendations, and remote Gemini calls directly in BigQuery.",
      "Tier 3 (No-Code Custom): Agent Platform AutoML when labeled domain-specific data exists in GCS or BigQuery and the team wants custom accuracy without writing neural network code.",
      "Tier 4 (Full Custom Code): Agent Platform Custom Training (Pre-built or Custom Containers) when custom loss functions, specific architectures, or distributed GPU/TPU clusters are required."
    ]
  },
  {
    id: "skew-elimination",
    title: "Eliminate Training-Serving Skew by Design",
    summary: "Guarantee that feature transformations and entity values at online inference time are mathematically identical to those seen during training.",
    points: [
      "Embed SQL feature transformations inside the BigQuery ML TRANSFORM clause so ML.PREDICT automatically applies training mean and standard deviation.",
      "Embed deterministic preprocessing (Keras preprocessing layers, Scikit-learn Pipelines, or versioned Agent Platform Pipelines KFP v2 transform steps) into the exported model artifact so serving applies training statistics identically.",
      "Use Agent Platform Feature Store with point-in-time historical lookups (read_instances_df) for offline training to prevent target leakage and time travel.",
      "Ensure Agent Platform Feature Store Online Serving (Bigtable) serves the exact same feature definitions at low latency (<10ms)."
    ]
  },
  {
    id: "genai-progression",
    title: "Grounding Before Fine-Tuning",
    summary: "Follow the strict Google Cloud GenAI customization progression: Prompt Engineering -> RAG / Grounding -> PEFT (LoRA) -> Full Fine-Tuning.",
    points: [
      "Use RAG (Agent Search or Vector Search ScaNN) when knowledge changes frequently, strict source citations are required, or document-level ACLs must be enforced.",
      "Use Parameter-Efficient Fine-Tuning (PEFT / LoRA) on Gemini when adapting tone, domain jargon, or strict JSON output schema formatting.",
      "Use Knowledge Distillation (Teacher-Student) to transfer reasoning from Gemini Pro into Gemini Flash for high-QPS, low-latency serving.",
      "Never use fine-tuning alone to inject rapidly changing factual knowledge or replace retrieval citations."
    ]
  },
  {
    id: "data-centric-io",
    title: "High-Throughput I/O & Accelerator Utilization",
    summary: "Keep GPUs and Cloud TPUs saturated by eliminating storage and CPU preprocessing bottlenecks.",
    points: [
      "Consolidate millions of small raw files on Cloud Storage into sharded TFRecord, Parquet, or WebDataset files (100 MB to 200 MB per shard) to prevent metadata RPC throttling.",
      "Interleave reading and decoding using parallel I/O and asynchronous prefetching (PyTorch DataLoader workers with pin_memory or tf.data AUTOTUNE) so accelerators stay saturated.",
      "Choose PyTorch DDP / FSDP or JAX pmap / shard_map data and model parallelism for multi-node GPU and Cloud TPU Pod training, or Ray on Gemini Enterprise Agent Platform for distributed Python and XGBoost workloads.",
      "Use Agent Platform Vizier with Bayesian optimization for expensive custom training hyperparameter tuning and MedianAutomatedStoppingConfig to prune unpromising trials early."
    ]
  },
  {
    id: "reproducible-mlops",
    title: "Level-2 CI/CD/CT MLOps Automation",
    summary: "Treat ML pipelines as versioned, reproducible code artifacts that automatically retrain, validate, and deploy models when data or performance shifts.",
    points: [
      "Use Kubeflow Pipelines (KFP v2) on Agent Platform Pipelines for lightweight, framework-agnostic orchestration across XGBoost, PyTorch, JAX, and BigQuery.",
      "Use Managed Service for Apache Airflow when cross-enterprise ETL orchestration spans non-ML systems, triggering Agent Platform Pipelines (KFP v2) for model retraining and evaluation.",
      "Enforce a Champion-Challenger evaluation gate in the pipeline (custom KFP evaluation component or Gen AI evals) before registering or deploying any retrained model.",
      "Track end-to-end artifact lineage (Dataset -> Transform -> Model -> Metrics) automatically in Agent Platform ML Metadata."
    ]
  }
];

export const pillars: Pillar[] = [
  {
    id: "effort-staircase",
    title: "1. Low-Code & Effort Staircase",
    color: "#41a1f4",
    description: "Architecting low-code AI solutions using Pre-trained APIs, Document AI, BigQuery ML, and Agent Platform AutoML.",
    focusAreas: [
      {
        title: "Pre-Trained APIs vs. Document AI Processors",
        description: "Choosing between general OCR and structured form/layout extraction.",
        recommendations: [
          "Use Cloud Vision API for general image labeling, face detection, and raw OCR text extraction.",
          "Use Document AI Specialized Processors (Invoice Parser, Form Parser, Layout Parser) when preserving tables, checkboxes, key-value pairs, or hierarchical document chunks for RAG.",
          "Use Document AI Custom Extractor when parsing proprietary enterprise form layouts."
        ]
      },
      {
        title: "BigQuery ML Model Selection & TRANSFORM",
        description: "Training and serving ML models directly inside BigQuery using SQL.",
        recommendations: [
          "Use LOGISTIC_REG or LINEAR_REG for fast baseline models, and BOOSTED_TREE_CLASSIFIER / REGRESSOR for high-accuracy nonlinear tabular relationships.",
          "Use ARIMA_PLUS for univariate time series and ARIMA_PLUS_XREG when external regressors (weather, promotions, macro indicators) influence the forecast.",
          "Always wrap preprocessing functions (ML.STANDARD_SCALER, ML.ONE_HOT_ENCODER, ML.QUANTILE_BUCKETIZE) inside the TRANSFORM clause to prevent training-serving skew.",
          "Export BQML models to Cloud Storage and run Apache Beam RunInference (apache_beam.ml.inference.RunInference) inside Dataflow for sub-50ms streaming predictions."
        ]
      },
      {
        title: "Agent Platform AutoML Tabular, Vision & Text",
        description: "Training custom neural architectures without writing model code.",
        recommendations: [
          "Use a chronological time-column split for time-sensitive tabular datasets to prevent future data leakage.",
          "Optimize for Area Under the Precision-Recall Curve (AUC PR) rather than ROC AUC when positive classes are rare (<1% fraud or defect rate).",
          "Choose AutoML Edge exports when models must run offline on mobile devices or factory floor cameras via LiteRT (TF Lite) or Coral Edge TPU."
        ]
      }
    ],
    examInsights: [
      "If data already lives in BigQuery and the team is SQL-proficient, BigQuery ML is almost always the correct answer over exporting data to Agent Platform.",
      "When a streaming Dataflow pipeline needs low-latency inference from a BQML model, export the BQML model to GCS and load it in-worker via RunInference rather than calling a remote REST endpoint per event.",
      "ARIMA_PLUS_XREG is the dedicated BQML model for multivariate forecasting with external variables."
    ],
    sharedFate: {
      google: [
        "Manages serverless SQL compute, distributed neural architecture search, and underlying API infrastructure.",
        "Automatically handles holiday effects, seasonal decomposition, and step changes inside ARIMA_PLUS."
      ],
      customer: [
        "Selects chronological splits to avoid target leakage and encapsulates feature scalers inside the TRANSFORM clause.",
        "Chooses evaluation metrics (such as AUC PR) aligned with class imbalance and business cost."
      ]
    }
  },
  {
    id: "genai-rag-tuning",
    title: "2. GenAI, RAG & Model Garden",
    color: "#bb9af7",
    description: "Building production Generative AI systems using Gemini, Agent Search, Vector Search (ScaNN), PEFT/LoRA, and Model Armor.",
    focusAreas: [
      {
        title: "Managed vs. Custom RAG Architectures",
        description: "Selecting between turnkey Agent Search and low-level Vector Search (ScaNN).",
        recommendations: [
          "Use Agent Search for turnkey enterprise RAG over PDFs, HTML, BigQuery, or Jira with built-in chunking, hybrid keyword+semantic ranking, and identity-aware document ACLs.",
          "Use Vector Search (ScaNN-based) when building custom sub-10ms approximate nearest neighbor (ANN) pipelines over tens of millions of custom embeddings.",
          "Choose Streaming Update indices in Vector Search when newly ingested vectors must be searchable within seconds; choose Batch Update indices for lower-cost periodic rebuilds."
        ]
      },
      {
        title: "PEFT (LoRA), RLHF & Distillation",
        description: "Adapting foundation models efficiently for domain style, schema adherence, and latency.",
        recommendations: [
          "Use Parameter-Efficient Fine-Tuning (PEFT / LoRA) with 100 to 1,000 curated prompt-response pairs to adapt model tone, domain terminology, or strict JSON formatting.",
          "Combine PEFT with RAG when a model needs both domain-specific output style and grounded citations from changing enterprise documents.",
          "Use Step-by-Step Distillation to train a fast Gemini Flash student model using reasoning traces generated by a Gemini Pro teacher model."
        ]
      },
      {
        title: "GenAI Evaluation & Model Armor Security",
        description: "Evaluating groundedness and defending against prompt injection and PII leaks.",
        recommendations: [
          "Use Gen AI evals with autorater metrics (Groundedness, Fulfillment, Fluency, Safety) and pairwise comparisons before promoting prompt or model changes.",
          "Deploy Google Cloud Model Armor in front of LLM endpoints to block prompt injection, jailbreak attempts, malicious URLs, and sensitive data exfiltration."
        ]
      }
    ],
    examInsights: [
      "Never fine-tune an LLM to memorize daily-changing manuals or enforce per-user access controls; always use RAG with Agent Search or Vector Search metadata filtering.",
      "Deploy open-weight models (DeepSeek-V3.2, Gemma 3, Mistral) from Agent Platform Model Garden using optimized vLLM containers on GPU endpoints with tensor parallelism.",
      "Use Document AI Layout Parser before embedding complex technical manuals so tables and section headers stay intact within each chunk."
    ],
    sharedFate: {
      google: [
        "Provides foundational Gemini weights, managed ScaNN vector indexing infrastructure, and Model Armor inspection engines.",
        "Maintains pre-hardened vLLM serving containers inside Agent Platform Model Garden."
      ],
      customer: [
        "Designs chunking strategies, enforces document ACL metadata filters, and curates high-quality golden evaluation sets.",
        "Configures safety thresholds, grounding citations, and prompt templates."
      ]
    }
  },
  {
    id: "feature-skew-prevention",
    title: "3. Data, DLP & Feature Store",
    color: "#73daca",
    description: "Managing collaborative data engineering, PII de-identification, reproducible preprocessing, and Agent Platform Feature Store.",
    focusAreas: [
      {
        title: "Agent Platform Feature Store (Offline vs. Online)",
        description: "Centralizing reusable features and preventing time-travel target leakage.",
        recommendations: [
          "Use BigQuery-backed offline storage for petabyte-scale historical batch training and point-in-time entity joins.",
          "Use Online Serving (Bigtable) for sub-10ms key-value feature lookup during real-time inference.",
          "Always generate historical training datasets using point-in-time lookups (read_instances_df with entity ID and event timestamp) so future feature values never leak into past labels."
        ]
      },
      {
        title: "Sensitive Data Protection (Cloud DLP)",
        description: "Discovering and de-identifying PII before data enters ML training pipelines.",
        recommendations: [
          "Use Deterministic Encryption (CryptoDeterministicConfig) or Format-Preserving Encryption (FPE) when pseudo-identifiers must preserve referential integrity for joins across tables.",
          "Use Character Masking or Redaction for unstructured free-text notes where joining on the redacted token is unnecessary.",
          "Use Bucketing or Generalization for quasi-identifiers (such as age or ZIP code) to reduce re-identification risk while retaining demographic signal."
        ]
      },
      {
        title: "Reproducible Preprocessing & Dataflow",
        description: "Computing full-pass dataset statistics and baking preprocessing into saved model artifacts.",
        recommendations: [
          "Execute Apache Beam / Dataflow or Ray on Gemini Enterprise Agent Platform jobs to compute global dataset statistics (mean, variance, vocabulary) at scale.",
          "Bake deterministic preprocessing layers (such as Keras preprocessing layers or Scikit-learn Pipelines) directly into the exported model artifact so raw serving inputs are transformed identically at inference time."
        ]
      }
    ],
    examInsights: [
      "If a question mentions training accuracy is 99% offline but drops to 60% in production after joining historical features, the root cause is time-travel data leakage; fix it with Agent Platform Feature Store point-in-time lookups.",
      "If PII must be masked while preserving the ability to join customer records across BigQuery tables, select Cloud DLP Deterministic Encryption.",
      "Use Agent Platform Workbench instances with a custom container in Artifact Registry for standardized, secure team environments."
    ],
    sharedFate: {
      google: [
        "Manages BigQuery offline storage, Online Serving nodes, and Cloud DLP inspection detectors.",
        "Automates artifact lineage tracking inside Agent Platform ML Metadata."
      ],
      customer: [
        "Defines entity schemas, enforces point-in-time timestamp joins, and configures DLP de-identification templates.",
        "Implements deterministic preprocessing layers for full-pass normalization."
      ]
    }
  },
  {
    id: "distributed-training-tpu",
    title: "4. Scaling Training & Accelerators",
    color: "#eab308",
    description: "Scaling prototypes into production distributed training jobs across GPUs, Cloud TPUs, Ray, and Agent Platform Vizier.",
    focusAreas: [
      {
        title: "Sharded Datasets & High-Throughput Input Pipelines",
        description: "Eliminating Cloud Storage small-file I/O bottlenecks.",
        recommendations: [
          "Convert millions of individual images or CSV rows into sharded TFRecord, Parquet, or WebDataset files (100 MB to 200 MB per shard) using Apache Beam on Dataflow.",
          "Use parallel Cloud Storage reads and asynchronous prefetching (PyTorch DataLoader with multiple workers or tf.data.AUTOTUNE) so accelerators stay saturated.",
          "Pair Cloud Storage FUSE caching or Managed Lustre with persistent Cloud Storage checkpointing for large distributed runs."
        ]
      },
      {
        title: "Distributed Training & Inference Parallelism",
        description: "Selecting the right PyTorch, JAX, Ray, or vLLM parallelism strategy for multi-GPU and TPU topologies.",
        recommendations: [
          "PyTorch DDP / FSDP: Synchronous data parallelism (DDP) across single or multi-node GPUs, and Fully Sharded Data Parallel (FSDP) to shard parameters, gradients, and optimizer states across GPUs.",
          "JAX (pmap / shard_map / GSPMD): SPMD data and tensor/pipeline model parallelism compiled with XLA for Cloud TPU Pods and multi-host GPU slices using bfloat16 mixed precision.",
          "Ray on Gemini Enterprise Agent Platform: Distributed Python execution for data preprocessing, distributed XGBoost training, and Ray Train / Tune clusters.",
          "vLLM Tensor & Pipeline Parallelism: Shards open-weight LLMs (such as DeepSeek-V3.2 and Gemma 3) across multiple GPUs for high-throughput serving."
        ]
      },
      {
        title: "Hyperparameter Tuning & Spot VMs",
        description: "Optimizing search efficiency and reducing compute costs.",
        recommendations: [
          "Use Bayesian Optimization (default in Agent Platform Hyperparameter Tuning / Vizier) for expensive deep learning jobs to converge in fewer trials than Grid or Random search.",
          "Enable MedianAutomatedStoppingConfig or DecayCurveAutomatedStoppingConfig to terminate poorly performing trials early.",
          "When using Spot / Preemptible VMs for long training jobs, write periodic model + optimizer checkpoints to a persistent Cloud Storage bucket and resume from the latest checkpoint on restart."
        ]
      }
    ],
    examInsights: [
      "If GPU utilization is <25% while training on millions of JPEG files in Cloud Storage, upgrading to larger GPUs will not help; convert to sharded TFRecords and add tf.data prefetching.",
      "Always pair Spot / Preemptible training workers with Cloud Storage checkpointing so preemptions do not lose hours of training progress.",
      "Use bfloat16 mixed precision on Cloud TPUs and NVIDIA A100/H100 GPUs to halve memory footprint and nearly double throughput without dynamic loss scaling."
    ],
    sharedFate: {
      google: [
        "Provisions high-speed NVLink GPU clusters, Cloud TPU Pods, and Vizier Bayesian optimization infrastructure.",
        "Replaces preempted Spot nodes automatically when capacity becomes available."
      ],
      customer: [
        "Structures input data into sharded TFRecords, configures tf.data prefetching, and implements checkpoint save/restore logic.",
        "Chooses log-scale priors for learning rates and configures early stopping rules."
      ]
    }
  },
  {
    id: "mlops-kfp-tfx",
    title: "5. MLOps Pipelines (KFP & Airflow)",
    color: "#f87171",
    description: "Automating and orchestrating end-to-end continuous training (CT) and continuous delivery (CD) pipelines.",
    focusAreas: [
      {
        title: "Agent Platform Pipelines (KFP v2) vs. Managed Airflow vs. Ray",
        description: "Choosing the right orchestration engine for ML workflows.",
        recommendations: [
          "Choose Agent Platform Pipelines (KFP v2) for serverless ML orchestration across PyTorch, JAX, XGBoost, and BigQuery ML with zero GKE cluster management.",
          "Choose Ray on Gemini Enterprise Agent Platform when scaling distributed Python preprocessing, Ray Train, or distributed XGBoost across managed clusters.",
          "Choose Managed Service for Apache Airflow for broad cross-enterprise ETL orchestration across non-ML systems, triggering Agent Platform Pipelines via operators when ML retraining is needed."
        ]
      },
      {
        title: "Champion-Challenger Gate & Canary Rollouts",
        description: "Preventing degraded retrained models from reaching production traffic.",
        recommendations: [
          "In Agent Platform Pipelines (KFP v2), configure an evaluation component (using sliced metrics or Gen AI evals) to compare the newly trained Challenger model against the currently deployed Champion model.",
          "Configure the deployment component to register and deploy only when the evaluation gate passes.",
          "Roll out newly approved models safely on a single Agent Platform Endpoint using traffic_split (e.g., 90% Champion, 10% Challenger) before shifting 100% traffic."
        ]
      },
      {
        title: "Event-Driven Retraining & Execution Caching",
        description: "Triggering continuous training automatically and avoiding redundant compute.",
        recommendations: [
          "Use Eventarc or Cloud Run functions listening to Pub/Sub notifications (from Cloud Storage object finalize or Model Monitoring alerts) to trigger Agent Platform Pipeline runs automatically.",
          "Enable execution caching on deterministic pipeline steps (ingestion, validation, transformation) to skip unchanged upstream steps during iterative debugging, and disable caching on steps that fetch live unpinned external state."
        ]
      }
    ],
    examInsights: [
      "A retrained model should NEVER overwrite the production endpoint directly without an automated evaluation comparison against the incumbent model.",
      "Agent Platform Pipelines is serverless and bills only per pipeline step execution, making it strictly preferable to running self-managed Kubeflow on GKE.",
      "Canary rollouts on Agent Platform use a single Endpoint with traffic_split across multiple DeployedModels so client applications never have to change their endpoint URL."
    ],
    sharedFate: {
      google: [
        "Executes serverless container steps on Agent Platform Pipelines, records lineage in Agent Platform ML Metadata, and routes endpoint traffic splits.",
        "Delivers Eventarc and Pub/Sub event triggers reliably."
      ],
      customer: [
        "Authors modular KFP v2 components, defines slice-level evaluation thresholds, and manages GitOps CI/CD via Cloud Build.",
        "Configures execution caching flags appropriately per component."
      ]
    }
  },
  {
    id: "monitoring-explainability",
    title: "6. Monitoring, Drift & Explainable AI",
    color: "#a9b1d6",
    description: "Monitoring production AI solutions for skew/drift, computing feature attributions, and optimizing serving latency.",
    focusAreas: [
      {
        title: "Training-Serving Skew vs. Prediction Drift",
        description: "Distinguishing baseline comparison vs. longitudinal production shift.",
        recommendations: [
          "Configure Training-Serving Skew detection when you have a reference training dataset in BigQuery or GCS and want to alert when live production inputs diverge from the training distribution.",
          "Configure Prediction Drift detection when you want to track how live feature or prediction distributions shift over time in production (or when training data is unavailable).",
          "Enable Attribution Skew / Drift monitoring to alert when the relative importance of top features shifts unexpectedly even if marginal feature distributions look stable."
        ]
      },
      {
        title: "Agent Platform Explainable AI Attribution Methods",
        description: "Selecting Integrated Gradients, Sampled Shapley, or XRAI based on model and modality.",
        recommendations: [
          "Sampled Shapley: Model-agnostic approximation of Shapley values; the standard choice for tabular models, XGBoost, Scikit-learn, and non-differentiable trees.",
          "Integrated Gradients: Computes path integrals of gradients along a straight line from a baseline to the input; requires a differentiable neural network (TensorFlow / PyTorch) and excels on dense high-dimensional inputs.",
          "XRAI (eXplanation with Ranked Area Integrals): Segments images into superpixels and ranks contiguous regions by attribution importance; designed specifically for Computer Vision image models."
        ]
      },
      {
        title: "Serving Optimization (NVIDIA Triton, Dynamic Batching & Privatepsc)",
        description: "Scaling online inference throughput while controlling cost and network security.",
        recommendations: [
          "Use NVIDIA Triton Inference Server with dynamic batching and concurrent model execution to group individual real-time requests into GPU mini-batches, maximizing GPU utilization.",
          "Apply post-training quantization (FP16 or INT8) or TensorRT compilation to shrink model size and accelerate inference latency.",
          "Deploy Agent Platform Private Endpoints with Private Service Connect (PSC) when low-latency gRPC/REST calls must remain strictly inside a VPC or hybrid Cloud Interconnect network."
        ]
      }
    ],
    examInsights: [
      "Remember the Explainable AI triad: Trees/Tabular = Sampled Shapley; Differentiable Neural Nets = Integrated Gradients; Images/Regions = XRAI.",
      "To minimize Agent Platform Model Monitoring overhead on a high-QPS endpoint, lower the request sampling rate (e.g., 10%) and aggregate monitoring evaluations over hourly or daily windows.",
      "Overall accuracy can hide subgroup fairness regressions; always evaluate sliced performance across protected attributes in your KFP evaluation pipeline or What-If Tool (WIT)."
    ],
    sharedFate: {
      google: [
        "Samples online prediction payloads asynchronously into BigQuery and computes Jensen-Shannon / L-infinity divergence metrics.",
        "Computes Shapley, Integrated Gradients, and XRAI attributions on managed Agent Platform endpoints."
      ],
      customer: [
        "Provides baseline training dataset schemas, tunes sampling rates and alert thresholds, and wires Pub/Sub alerts to retraining pipelines.",
        "Audits slice-level fairness metrics before model promotion."
      ]
    }
  }
];

export const crossPillars: CrossPillar[] = [
  {
    id: "diagnostic-symptoms",
    title: "High-Yield Exam Diagnostic Lookup",
    description: "Instant symptom-to-remediation mapping for the most common PMLE troubleshooting scenarios.",
    insights: [
      "**High Training Accuracy (99%), Low Validation Accuracy (62%)**: Overfitting. Fix with L1/L2 regularization, Dropout, Data Augmentation, Early Stopping, or simplifying the model.",
      "**Low Training Accuracy (58%), Low Validation Accuracy (56%)**: Underfitting (high bias). Fix by increasing model capacity, adding richer features, training longer, or decreasing regularization.",
      "**Great Offline Validation (98%), Terrible Production Accuracy (55%)**: Training-Serving Skew or Time-Travel Target Leakage. Fix with BQML TRANSFORM, baked-in preprocessing layers, or Agent Platform Feature Store point-in-time lookups.",
      "**Low GPU Utilization (<20%) During Custom Training**: Storage / CPU I/O Bottleneck. Fix by converting small files to sharded TFRecords or Parquet (100-200 MB) and adding parallel reads + prefetching.",
      "**NaN Loss During Deep Network Training**: Exploding Gradients or corrupt data. Fix by enabling Gradient Clipping, lowering the learning rate, checking for NaN/Inf values in data validation, and using Batch/Layer Normalization."
    ]
  },
  {
    id: "responsible-ai-fairness",
    title: "Responsible AI, Fairness & Lineage",
    description: "Governance, subgroup fairness auditing, and compliance controls tested across all PMLE domains.",
    insights: [
      "**Subgroup Slicing**: Never rely solely on aggregate accuracy or ROC AUC; evaluate False Positive Rate (FPR) and False Negative Rate (FNR) across demographic and regional slices inside your KFP evaluation pipeline.",
      "**Counterfactual Testing (LIT & WIT)**: Use the Learning Interpretability Tool (LIT) for NLP/LLM token salience and counterfactual probes, and the What-If Tool (WIT) for interactive tabular threshold analysis.",
      "**Audit Lineage (Agent Platform ML Metadata)**: Every regulated production pipeline should log dataset URIs, hyperparameters, evaluation slices, and model artifacts to Agent Platform ML Metadata for auditability.",
      "**VPC Service Controls & CMEK**: Protect sensitive training data and notebooks against data exfiltration by placing Agent Platform Workbench, Cloud Storage, and BigQuery inside a VPC-SC perimeter with Customer-Managed Encryption Keys."
    ]
  }
];
