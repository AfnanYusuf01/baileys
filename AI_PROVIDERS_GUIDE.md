# 🤖 AI Providers System Guide

This guide explains how to use the new multi-provider AI system that supports OpenAI, DeepSeek, Claude, Gemini, Groq, and more.

## 🚀 Quick Start

### 1. Set up API Keys

Copy the environment template:

```bash
cp env-ai-providers.example .env-ai
```

Add your API keys to `.env-ai`:

```bash
# You only need the providers you want to use
OPENAI_API_KEY=sk-your-openai-key-here
DEEPSEEK_API_KEY=sk-your-deepseek-key-here
ANTHROPIC_API_KEY=sk-ant-your-claude-key-here
```

### 2. Test the System

```bash
node test-ai-providers.js
```

### 3. Use in Your Code

```javascript
const UniversalAIService = require("./src/services/UniversalAIService");

// Initialize with default provider
const aiService = new UniversalAIService("deepseek"); // or 'openai', 'claude', etc.

// Send a message
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Hello!" },
];

const response = await aiService.chatCompletion(messages, {
  provider: "deepseek", // Override default
  model: "deepseek-chat",
  maxTokens: 500,
  temperature: 0.7,
});

console.log(response.content);
```

## 💰 Cost Comparison

Based on current pricing (per 1K tokens):

| Provider     | Model             | Input    | Output   | Use Case            |
| ------------ | ----------------- | -------- | -------- | ------------------- |
| **DeepSeek** | deepseek-chat     | $0.00014 | $0.00028 | 🏆 **Best Budget**  |
| OpenAI       | gpt-3.5-turbo     | $0.001   | $0.002   | Budget              |
| OpenAI       | gpt-4o-mini       | $0.00015 | $0.0006  | Balanced            |
| Claude       | claude-3-haiku    | $0.00025 | $0.00125 | Balanced            |
| OpenAI       | gpt-4o            | $0.0025  | $0.01    | Premium             |
| Claude       | claude-3.5-sonnet | $0.003   | $0.015   | 🏆 **Best Quality** |

**Example Cost for 1000 customer service responses:**

- DeepSeek: ~$0.50
- GPT-3.5-turbo: ~$3.00
- GPT-4o: ~$15.00
- Claude 3.5 Sonnet: ~$20.00

## 🎯 Provider Recommendations

### For Customer Service (Your Use Case):

#### 🥇 **Best Overall: DeepSeek**

- **Cost**: Extremely cheap (~90% savings vs GPT-3.5)
- **Quality**: Comparable to GPT-3.5-turbo
- **Speed**: Fast API responses
- **Perfect for**: High-volume customer service

#### 🥈 **Best Quality: Claude 3.5 Sonnet**

- **Cost**: Premium pricing
- **Quality**: Superior conversational abilities
- **Speed**: Good
- **Perfect for**: Premium customer service, complex queries

#### 🥉 **Best Balanced: GPT-4o Mini**

- **Cost**: Reasonable
- **Quality**: Good
- **Speed**: Fast
- **Perfect for**: Mixed workloads

## 📊 Usage Examples

### Basic Usage

```javascript
const aiService = new UniversalAIService();

// Use default provider (OpenAI)
const response1 = await aiService.chatCompletion(messages);

// Use specific provider
const response2 = await aiService.chatCompletion(messages, {
  provider: "deepseek",
  model: "deepseek-chat",
});
```

### Cost Tracking

```javascript
// Get usage statistics
const stats = aiService.getStats();
console.log(`Total cost: ${stats.formattedTotalCost}`);
console.log(`Requests: ${stats.requests}`);
console.log(
  `Average cost per request: $${stats.averageCostPerRequest.toFixed(6)}`
);
```

### Provider Comparison

```javascript
const {
  getRecommendedModels,
  calculateCost,
} = require("./src/config/aiProviders");

// Get budget-friendly options
const budgetModels = getRecommendedModels("budget");
console.log("Budget options:", budgetModels);

// Calculate cost for specific usage
const cost = calculateCost("deepseek", "deepseek-chat", 1000, 500);
console.log(`Cost: ${cost.formatted}`);
```

### Testing Providers

```javascript
// Test a specific provider
const testResult = await aiService.testProvider("deepseek");
if (testResult.success) {
  console.log("DeepSeek is working!");
} else {
  console.log("Error:", testResult.error);
}

// Compare multiple providers
const comparison = await aiService.compareProviders(messages, [
  { provider: "deepseek", model: "deepseek-chat" },
  { provider: "openai", model: "gpt-3.5-turbo" },
]);
```

## 🔧 Configuration Options

### Environment Variables

```bash
# Provider selection
AI_DEFAULT_PROVIDER=deepseek
AI_FALLBACK_PROVIDER=openai

# Cost controls
AI_DAILY_COST_LIMIT=10.00
AI_MONTHLY_COST_LIMIT=100.00

# Performance
AI_REQUEST_TIMEOUT=30000
AI_MAX_RETRIES=3

# Quality
AI_TEMPERATURE=0.7
AI_MAX_TOKENS=1000
```

### Provider-Specific Models

```bash
# Use specific models for each provider
OPENAI_MODEL=gpt-4o-mini
DEEPSEEK_MODEL=deepseek-chat
CLAUDE_MODEL=claude-3-haiku-20240307
GEMINI_MODEL=gemini-1.5-flash
GROQ_MODEL=llama-3.1-70b-versatile
```

## 🛠️ Integration with Existing Code

To integrate with your current WhatsApp service, you can:

### Option 1: Replace OpenAI Service

```javascript
// In your existing code, replace:
// const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// With:
const aiService = new UniversalAIService("deepseek"); // Much cheaper!

// Then replace OpenAI calls:
// const response = await openai.chat.completions.create({...});

// With:
const response = await aiService.chatCompletion(messages, {
  provider: "deepseek",
  maxTokens: 500,
});
```

### Option 2: Gradual Migration

```javascript
// Use the new system for new features
const aiService = new UniversalAIService("deepseek");

// Keep existing OpenAI code for now
// Gradually migrate endpoints one by one
```

## 📈 Performance Tips

### 1. **Use DeepSeek for High Volume**

- 90% cost savings compared to OpenAI
- Similar quality for customer service
- Fast response times

### 2. **Use Claude for Complex Queries**

- Best quality responses
- Great for handling difficult customer issues
- Better at following instructions

### 3. **Use Groq for Speed**

- Ultra-fast inference (sub-second responses)
- Good for real-time chat applications
- Reasonable pricing

### 4. **Implement Fallbacks**

```javascript
const aiService = new UniversalAIService("deepseek");

try {
  const response = await aiService.chatCompletion(messages, {
    provider: "deepseek",
  });
} catch (error) {
  // Fallback to OpenAI if DeepSeek fails
  const response = await aiService.chatCompletion(messages, {
    provider: "openai",
  });
}
```

## 🔍 Monitoring & Analytics

### Track Usage

```javascript
// Get detailed statistics
const stats = aiService.getStats();

// Log costs by provider
Object.entries(stats.costs.byProvider).forEach(([provider, cost]) => {
  console.log(`${provider}: $${cost.toFixed(6)}`);
});
```

### Set Cost Alerts

```javascript
const stats = aiService.getStats();
if (stats.costs.total > 5.0) {
  console.warn("Daily cost limit approaching!");
  // Switch to cheaper provider or reduce usage
}
```

## 🚨 Migration from Current System

If you want to migrate your existing WhatsApp service:

1. **Test the new system** with `node test-ai-providers.js`
2. **Add DeepSeek API key** to your environment
3. **Create a backup** of your current AI service
4. **Gradually replace** OpenAI calls with Universal AI Service
5. **Monitor costs** and performance
6. **Optimize** based on usage patterns

## 💡 Pro Tips

1. **Start with DeepSeek** - It's 90% cheaper than OpenAI with similar quality
2. **Use Claude for premium customers** - Better quality responses
3. **Implement cost tracking** - Monitor your AI spending
4. **Set up fallbacks** - Don't rely on a single provider
5. **Test regularly** - API availability can change

## 🆘 Troubleshooting

### Common Issues:

**"API key not found"**

- Make sure you've set the environment variable
- Check the key format (each provider has different prefixes)

**"Provider validation failed"**

- Verify your API key is correct
- Check if the provider is enabled in the config

**"Model not found"**

- Use `getModel()` to check available models
- Some models might not be available in your region

**High costs**

- Switch to DeepSeek for budget-friendly option
- Implement cost limits and monitoring
- Reduce max_tokens for shorter responses

---

## 🎉 Ready to Save Money?

With DeepSeek, you can reduce your AI costs by **90%** while maintaining similar quality. Perfect for high-volume customer service applications!

Try it now:

```bash
# Set your DeepSeek API key
export DEEPSEEK_API_KEY=sk-your-key-here

# Test it
node test-ai-providers.js
```
