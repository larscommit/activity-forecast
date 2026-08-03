export const typeDefs = `
  type Query {
    """
    Resolve a free-text place name to up to five candidate locations, best match first.
    Returns an empty list for an unknown place or a blank query — neither is an error.
    """
    searchLocations(query: String!): [Location!]!

    """
    Score the next seven days for a resolved location. Pass a location returned by searchLocations.
    """
    activityForecast(location: LocationInput!): ActivityForecast!
  }

  input LocationInput {
    name: String!
    latitude: Float!
    longitude: Float!
    country: String
    admin1: String
    timezone: String
    elevation: Float
  }

  type Location {
    id: ID!
    name: String!
    latitude: Float!
    longitude: Float!
    country: String
    """
    Administrative area (state, region, county) when the geocoder provides one.
    """
    admin1: String
    timezone: String
    """
    Metres above sea level. Context for how much the skiing estimate can be trusted.
    """
    elevation: Float
  }

  type ActivityForecast {
    location: Location!
    """
    ISO-8601 timestamp of when this forecast was generated.
    """
    generatedAt: String!
    days: [ForecastDay!]!
    """
    Plain-language limitations of this particular result. Show these to the user.
    """
    assumptions: [String!]!
    """
    Highest-scoring day per activity, tie-broken towards the earlier date.
    """
    bestDays: [BestDay!]!
  }

  type BestDay {
    activity: ActivityType!
    """
    Null when the activity could not be scored for any day.
    """
    date: String
    score: Int
    label: String!
    available: Boolean!
    reason: String!
  }

  type ForecastDay {
    """
    ISO date (YYYY-MM-DD) in the location's local timezone.
    """
    date: String!
    weatherSummary: WeatherSummary!
    activities: [ActivityScore!]!
  }

  type WeatherSummary {
    weatherCode: Int
    weatherDescription: String!
    minimumTemperatureC: Float
    maximumTemperatureC: Float
    apparentMaximumTemperatureC: Float
    precipitationMm: Float
    rainMm: Float
    snowfallCm: Float
    """
    Trailing three-day snowfall total used by the skiing model.
    """
    recentSnowfallCm: Float
    maximumWindKph: Float
    maximumWindGustKph: Float
    sunshineHours: Float
    daylightHours: Float
    cloudCoverPercent: Float
    visibilityKm: Float
    waveHeightM: Float
    wavePeriodSeconds: Float
    waveDirectionDegrees: Float
    seaSurfaceTemperatureC: Float
  }

  enum ActivityType {
    SKIING
    SURFING
    OUTDOOR_SIGHTSEEING
    INDOOR_SIGHTSEEING
  }

  type ActivityScore {
    activity: ActivityType!
    """
    0-100, or null when the activity cannot be scored responsibly. Null is NOT zero:
    zero means "conditions are bad", null means "we cannot answer".
    """
    score: Int
    """
    Excellent | Good | Fair | Poor | Very poor | Unavailable
    """
    label: String!
    available: Boolean!
    """
    Human-readable reasoning, including any caveats that must not be stripped.
    """
    explanation: String!
    factors: [ScoreFactor!]!
  }

  type ScoreFactor {
    name: String!
    """
    Formatted measurement including units, e.g. "1.4 m".
    """
    value: String!
    """
    Points this factor contributed to the final score. May be negative.
    """
    contribution: Float!
    explanation: String!
  }
`;
